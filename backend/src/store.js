const { v4: uuidv4 } = require('uuid');

function nowIso() {
  return new Date().toISOString();
}

function pct(part, total) {
  if (total <= 0) return 50;
  return Math.round((part / total) * 100);
}

/**
 * 简化 mock 数据仓库（内存态，进程重启会丢失）
 * - votes/aiContent/debate/streams/users 均支持按 stream_id 维度隔离
 */
class Store {
  constructor() {
    this._streams = new Map(); // streamId -> stream
    this._activeStreamId = null;

    this._debates = new Map(); // streamId -> debate
    this._votes = new Map(); // streamId -> { leftVotes, rightVotes }
    this._ai = new Map(); // streamId -> aiContent[]
    this._users = new Map(); // userId -> user

    this._initDefaults();
  }

  _initDefaults() {
    const defaultStream = {
      id: `stream-${Date.now()}-default`,
      name: '默认直播流',
      url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      type: 'hls',
      description: '用于演示的 HLS 测试流',
      enabled: true,
      createdAt: nowIso(),
      updatedAt: nowIso()
    };
    this._streams.set(defaultStream.id, defaultStream);
    this._activeStreamId = defaultStream.id;

    const debate = {
      id: 'debate-default-001',
      title: '如果有一个能一键消除痛苦的按钮，你会按吗？',
      description: '关于痛苦、成长与选择的辩论',
      leftPosition: '按下',
      rightPosition: '不按',
      updatedAt: nowIso()
    };
    this._debates.set(defaultStream.id, debate);

    this._votes.set(defaultStream.id, { leftVotes: 0, rightVotes: 0 });

    this._ai.set(defaultStream.id, [
      {
        id: uuidv4(),
        debate_id: debate.id,
        text: '正方观点：痛苦是成长的必要经历。',
        side: 'left',
        timestamp: Date.now() - 5 * 60 * 1000,
        comments: [],
        likes: 12
      },
      {
        id: uuidv4(),
        debate_id: debate.id,
        text: '反方观点：如果能消除痛苦，为何不呢？',
        side: 'right',
        timestamp: Date.now() - 4 * 60 * 1000,
        comments: [],
        likes: 18
      }
    ]);
  }

  streamIdFromReq(req) {
    return (
      req.query.stream_id ||
      req.query.streamId ||
      req.body?.stream_id ||
      req.body?.streamId ||
      this._activeStreamId
    );
  }

  getStreams() {
    return Array.from(this._streams.values());
  }

  getActiveStream() {
    if (this._activeStreamId && this._streams.has(this._activeStreamId)) {
      return this._streams.get(this._activeStreamId);
    }
    return this.getStreams().find((s) => s.enabled) || null;
  }

  getStreamById(id) {
    return this._streams.get(id) || null;
  }

  addStream(input) {
    const id = input.id || `stream-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const stream = {
      id,
      name: String(input.name || '').trim(),
      url: String(input.url || '').trim(),
      type: input.type || 'hls',
      description: String(input.description || '').trim(),
      enabled: input.enabled !== false,
      createdAt: nowIso(),
      updatedAt: nowIso()
    };
    this._streams.set(id, stream);
    if (!this._activeStreamId || stream.enabled) this._activeStreamId = id;
    if (!this._votes.has(id)) this._votes.set(id, { leftVotes: 0, rightVotes: 0 });
    if (!this._debates.has(id)) this._debates.set(id, { ...this._debates.get(this._activeStreamId) });
    if (!this._ai.has(id)) this._ai.set(id, []);
    return stream;
  }

  updateStream(id, patch) {
    const existing = this.getStreamById(id);
    if (!existing) return null;
    const updated = { ...existing, ...patch, id, updatedAt: nowIso() };
    this._streams.set(id, updated);
    return updated;
  }

  deleteStream(id) {
    const existing = this.getStreamById(id);
    if (!existing) return null;
    this._streams.delete(id);
    if (this._activeStreamId === id) {
      this._activeStreamId = this.getStreams().find((s) => s.enabled)?.id || null;
    }
    return existing;
  }

  getDebate(streamId) {
    if (!this._debates.has(streamId)) {
      this._debates.set(streamId, {
        id: `debate-${streamId}`,
        title: '默认辩题',
        description: '',
        leftPosition: '正方',
        rightPosition: '反方',
        updatedAt: nowIso()
      });
    }
    return this._debates.get(streamId);
  }

  updateDebate(streamId, patch) {
    const current = this.getDebate(streamId);
    const next = {
      ...current,
      ...patch,
      updatedAt: nowIso()
    };
    this._debates.set(streamId, next);
    return next;
  }

  getVotes(streamId) {
    if (!this._votes.has(streamId)) this._votes.set(streamId, { leftVotes: 0, rightVotes: 0 });
    return this._votes.get(streamId);
  }

  getVotesSummary(streamId) {
    const v = this.getVotes(streamId);
    const total = v.leftVotes + v.rightVotes;
    return {
      leftVotes: v.leftVotes,
      rightVotes: v.rightVotes,
      totalVotes: total,
      leftPercentage: pct(v.leftVotes, total),
      rightPercentage: pct(v.rightVotes, total)
    };
  }

  addVotes(streamId, leftDelta, rightDelta) {
    const v = this.getVotes(streamId);
    v.leftVotes = Math.max(0, v.leftVotes + (parseInt(leftDelta, 10) || 0));
    v.rightVotes = Math.max(0, v.rightVotes + (parseInt(rightDelta, 10) || 0));
    return this.getVotesSummary(streamId);
  }

  setVotes(streamId, leftVotes, rightVotes) {
    const v = this.getVotes(streamId);
    v.leftVotes = Math.max(0, parseInt(leftVotes, 10) || 0);
    v.rightVotes = Math.max(0, parseInt(rightVotes, 10) || 0);
    return this.getVotesSummary(streamId);
  }

  resetVotes(streamId) {
    return this.setVotes(streamId, 0, 0);
  }

  getAiContent(streamId) {
    if (!this._ai.has(streamId)) this._ai.set(streamId, []);
    return this._ai.get(streamId);
  }

  addAiContent(streamId, { text, side, debate_id }) {
    const debate = this.getDebate(streamId);
    const item = {
      id: uuidv4(),
      debate_id: debate_id || debate.id,
      text: String(text || '').trim(),
      side: side === 'right' ? 'right' : 'left',
      timestamp: Date.now(),
      comments: [],
      likes: 0
    };
    this.getAiContent(streamId).unshift(item);
    return item;
  }

  addComment(streamId, { contentId, user, text, avatar }) {
    const list = this.getAiContent(streamId);
    const content = list.find((x) => String(x.id) === String(contentId));
    if (!content) return null;
    const comment = {
      id: uuidv4(),
      user: user || '匿名用户',
      text: String(text || '').trim(),
      time: '刚刚',
      avatar: avatar || '👤',
      likes: 0
    };
    content.comments.push(comment);
    return comment;
  }

  like(streamId, { contentId, commentId }) {
    const list = this.getAiContent(streamId);
    const content = list.find((x) => String(x.id) === String(contentId));
    if (!content) return null;
    if (commentId !== undefined && commentId !== null) {
      const comment = content.comments.find((c) => String(c.id) === String(commentId));
      if (!comment) return { missing: 'comment' };
      comment.likes += 1;
      return { commentLikes: comment.likes };
    }
    content.likes += 1;
    return { contentLikes: content.likes };
  }

  upsertUser({ id, nickName, avatarUrl }) {
    const existing = this._users.get(id);
    const user = {
      id,
      nickname: nickName || existing?.nickname || '微信用户',
      avatar: avatarUrl || existing?.avatar || '/static/logo.png',
      joinTime: existing?.joinTime || nowIso(),
      statistics: existing?.statistics || { totalVotes: 0, totalComments: 0, totalLikes: 0 }
    };
    this._users.set(id, user);
    return user;
  }

  getUsers() {
    return Array.from(this._users.values());
  }
}

module.exports = { Store };

