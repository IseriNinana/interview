const express = require('express');
const cors = require('cors');
const { Store } = require('./store');

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 8081;
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';

const app = express();
const store = new Store();

app.use(
  cors({
    origin: CORS_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin']
  })
);
app.use(express.json({ limit: '1mb' }));

app.get('/health', (req, res) => {
  res.json({ ok: true, service: 'live-debate-backend', ts: Date.now() });
});

// ============ 小程序 / 公共接口 ============
app.get(['/api/votes', '/api/v1/votes'], (req, res) => {
  const streamId = store.streamIdFromReq(req);
  res.json({ success: true, data: store.getVotesSummary(streamId) });
});

app.get(['/api/debate-topic', '/api/v1/debate-topic'], (req, res) => {
  const streamId = store.streamIdFromReq(req);
  const debate = store.getDebate(streamId);
  res.json({
    success: true,
    data: { id: debate.id, title: debate.title, description: debate.description }
  });
});

app.get(['/api/ai-content', '/api/v1/ai-content'], (req, res) => {
  const streamId = store.streamIdFromReq(req);
  res.json({ success: true, data: store.getAiContent(streamId) });
});

app.post('/api/comment', (req, res) => {
  const streamId = store.streamIdFromReq(req);
  const { contentId, user, text, avatar } = req.body || {};
  if (!contentId || !text || String(text).trim().length === 0) {
    return res.status(400).json({ success: false, message: '缺少必要参数: contentId 和 text' });
  }
  const comment = store.addComment(streamId, { contentId, user, text, avatar });
  if (!comment) return res.status(404).json({ success: false, message: '内容不存在' });
  return res.json({ success: true, data: comment });
});

app.post('/api/like', (req, res) => {
  const streamId = store.streamIdFromReq(req);
  const { contentId, commentId } = req.body || {};
  if (!contentId) return res.status(400).json({ success: false, message: '缺少必要参数: contentId' });

  const liked = store.like(streamId, { contentId, commentId });
  if (!liked) return res.status(404).json({ success: false, message: '内容不存在' });
  if (liked.missing === 'comment') return res.status(404).json({ success: false, message: '评论不存在' });

  if (liked.commentLikes !== undefined) return res.json({ success: true, data: { likes: liked.commentLikes } });
  return res.json({ success: true, data: { likes: liked.contentLikes } });
});

// 微信登录（mock）
app.post('/api/wechat-login', (req, res) => {
  const { code, userInfo } = req.body || {};
  if (!code) return res.status(400).json({ success: false, message: '缺少必要参数: code' });

  const openid = `mock_openid_${Date.now()}`;
  const session_key = `mock_session_key_${Math.random().toString(36).slice(2)}`;
  store.upsertUser({
    id: openid,
    nickName: userInfo?.nickName,
    avatarUrl: userInfo?.avatarUrl
  });

  res.json({
    success: true,
    data: {
      openid,
      session_key,
      unionid: null,
      userInfo: userInfo || { nickName: '微信用户', avatarUrl: '/static/logo.png' },
      loginTime: new Date().toISOString(),
      isMock: true
    }
  });
});

// 用户投票（兼容两种格式） /api/user-vote + /api/v1/user-vote
app.post(['/api/user-vote', '/api/v1/user-vote'], (req, res) => {
  const streamId = store.streamIdFromReq(req);
  const body = req.body || {};
  const { side, votes, leftVotes, rightVotes } = body;

  // 100 票分配
  if (leftVotes !== undefined && rightVotes !== undefined) {
    const l = parseInt(leftVotes, 10) || 0;
    const r = parseInt(rightVotes, 10) || 0;
    const total = l + r;
    if (total !== 100) {
      return res.status(400).json({
        success: false,
        message: `票数分配错误: 正方 ${l} + 反方 ${r} = ${total}，必须等于100`
      });
    }
    const summary = store.addVotes(streamId, l, r);
    return res.json({ success: true, data: summary, message: '投票成功 (100票分配制)' });
  }

  // 增量投票
  if (side && (votes !== undefined || votes === null)) {
    if (side !== 'left' && side !== 'right') {
      return res.status(400).json({ success: false, message: "参数错误: side 必须为 'left' 或 'right'" });
    }
    const count = parseInt(votes, 10) || 10;
    if (count < 1 || count > 1000) {
      return res.status(400).json({ success: false, message: '参数错误: 投票数量必须在 1-1000 之间' });
    }
    const summary = side === 'left' ? store.addVotes(streamId, count, 0) : store.addVotes(streamId, 0, count);
    return res.json({ success: true, data: summary, message: '投票成功 (增量投票)' });
  }

  return res.status(400).json({
    success: false,
    message: '参数错误: 请提供 { leftVotes, rightVotes } 或 { side, votes }'
  });
});

// ============ 管理端接口（/api/admin/* 及 /api/v1/admin/*） ============
app.get(['/api/admin/dashboard', '/api/v1/admin/dashboard'], (req, res) => {
  const streamId = store.streamIdFromReq(req);
  const votes = store.getVotesSummary(streamId);
  const debate = store.getDebate(streamId);
  const activeStream = store.getActiveStream();
  const users = store.getUsers();

  res.json({
    success: true,
    data: {
      totalUsers: users.length,
      activeUsers: 0,
      isLive: false,
      liveStreamUrl: null,
      streamId: streamId || null,
      activeStreamUrl: activeStream?.url || null,
      activeStreamId: activeStream?.id || null,
      activeStreamName: activeStream?.name || null,
      totalVotes: votes.totalVotes,
      leftVotes: votes.leftVotes,
      rightVotes: votes.rightVotes,
      leftPercentage: votes.leftPercentage,
      rightPercentage: votes.rightPercentage,
      totalComments: 0,
      totalLikes: 0,
      aiStatus: 'stopped',
      debateTopic: {
        title: debate.title,
        leftSide: debate.leftPosition || '正方',
        rightSide: debate.rightPosition || '反方',
        description: debate.description
      },
      liveStartTime: null,
      liveDuration: 0
    },
    timestamp: Date.now()
  });
});

app.get(['/api/admin/streams', '/api/v1/admin/streams'], (req, res) => {
  const streams = store.getStreams();
  res.json({
    success: true,
    data: {
      streams: streams.map((s) => ({ ...s, liveStatus: { isLive: false, liveId: null, startTime: null, stopTime: null, streamUrl: s.url } })),
      total: streams.length
    },
    timestamp: Date.now()
  });
});

app.post('/api/admin/streams', (req, res) => {
  const { name, url, type, description, enabled } = req.body || {};
  if (!name || !url || !type) {
    return res.status(400).json({ success: false, message: '缺少必要参数: name, url, type 必填' });
  }
  const stream = store.addStream({ name, url, type, description, enabled });
  return res.json({ success: true, data: stream, message: '直播流添加成功', timestamp: Date.now() });
});

app.put('/api/admin/streams/:id', (req, res) => {
  const updated = store.updateStream(req.params.id, req.body || {});
  if (!updated) return res.status(404).json({ success: false, message: '直播流不存在' });
  return res.json({ success: true, data: updated, message: '直播流更新成功', timestamp: Date.now() });
});

app.delete('/api/admin/streams/:id', (req, res) => {
  const deleted = store.deleteStream(req.params.id);
  if (!deleted) return res.status(404).json({ success: false, message: '直播流不存在' });
  return res.json({ success: true, data: { id: deleted.id, name: deleted.name }, message: '直播流删除成功', timestamp: Date.now() });
});

app.get('/api/admin/users', (req, res) => {
  res.json(store.getUsers());
});

app.get('/api/admin/users/:id', (req, res) => {
  const user = store.getUsers().find((u) => String(u.id) === String(req.params.id));
  if (!user) return res.status(404).json({ error: '用户不存在' });
  return res.json(user);
});

app.put('/api/admin/debate', (req, res) => {
  const streamId = store.streamIdFromReq(req);
  const updated = store.updateDebate(streamId, req.body || {});
  res.json(updated);
});

app.get('/api/admin/debate', (req, res) => {
  const streamId = store.streamIdFromReq(req);
  res.json(store.getDebate(streamId));
});

// 按直播流获取/关联辩题（与 admin-api.js 中 /api/v1/admin/streams/:id/debate 一致）
app.get(['/api/admin/streams/:id/debate', '/api/v1/admin/streams/:id/debate'], (req, res) => {
  const streamId = req.params.id;
  if (!store.getStreamById(streamId)) {
    return res.status(404).json({ success: false, message: '直播流不存在' });
  }
  return res.json({ success: true, data: store.getDebate(streamId) });
});

app.put(['/api/admin/streams/:id/debate', '/api/v1/admin/streams/:id/debate'], (req, res) => {
  const streamId = req.params.id;
  const { debate_id: debateId } = req.body || {};
  if (!store.getStreamById(streamId)) {
    return res.status(404).json({ success: false, message: '直播流不存在' });
  }
  if (!debateId) {
    return res.status(400).json({ success: false, message: '缺少必要参数: debate_id' });
  }
  const streams = store.getStreams();
  let source = null;
  for (const s of streams) {
    const d = store.getDebate(s.id);
    if (d && String(d.id) === String(debateId)) {
      source = d;
      break;
    }
  }
  if (!source) {
    return res.status(404).json({ success: false, message: '辩题不存在' });
  }
  store.updateDebate(streamId, {
    title: source.title,
    description: source.description,
    leftPosition: source.leftPosition,
    rightPosition: source.rightPosition
  });
  return res.json({ success: true, data: store.getDebate(streamId), timestamp: Date.now() });
});

app.delete(['/api/admin/streams/:id/debate', '/api/v1/admin/streams/:id/debate'], (req, res) => {
  const streamId = req.params.id;
  if (!store.getStreamById(streamId)) {
    return res.status(404).json({ success: false, message: '直播流不存在' });
  }
  store.updateDebate(streamId, {
    title: '默认辩题',
    description: '',
    leftPosition: '正方',
    rightPosition: '反方'
  });
  return res.json({
    success: true,
    data: store.getDebate(streamId),
    message: '已解除关联',
    timestamp: Date.now()
  });
});

// 观看人数（后台仪表盘轮询；独立 backend 暂无 WebSocket 计数，先返回 0 占位）
function buildViewersPayload(store, streamId) {
  const list = store.getStreams();
  const streams = {};
  list.forEach((s) => {
    streams[s.id] = 0;
  });
  const totalConnections = 0;
  if (streamId) {
    return {
      streamId,
      viewers: streams[streamId] ?? 0,
      timestamp: Date.now()
    };
  }
  return {
    streams,
    totalConnections,
    timestamp: Date.now()
  };
}

app.get(
  ['/api/admin/live/viewers', '/api/v1/admin/live/viewers'],
  (req, res) => {
    const streamId = req.query.stream_id || req.query.streamId || null;
    const data = buildViewersPayload(store, streamId);
    res.json({ success: true, data });
  }
);

app.post(
  ['/api/admin/live/broadcast-viewers', '/api/v1/admin/live/broadcast-viewers'],
  (req, res) => {
    const streamId = req.body?.streamId || req.query.stream_id || req.query.streamId || null;
    const data = buildViewersPayload(store, streamId);
    res.json({
      success: true,
      data: streamId ? { streamId: data.streamId, viewers: data.viewers } : data,
      message: '观看人数广播成功',
      timestamp: Date.now()
    });
  }
);

// 兜底 404（只对 /api*）
app.use((req, res, next) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ success: false, error: 'Not Found', path: req.path, message: `API路由 ${req.path} 未定义` });
  }
  return next();
});

app.listen(PORT, '0.0.0.0', () => {
  // eslint-disable-next-line no-console
  console.log(`[backend] listening on :${PORT}`);
});

module.exports = app;

