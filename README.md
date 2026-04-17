# Live Debate 全栈演示（Frontend + Gateway + Mock Backend）

## 📌 基本信息

- **项目名称**：Live Debate 全栈演示
- **目标**：为给定前端与网关项目补齐一个可独立部署的后端服务（mock 数据），保证前端主要功能可完整演示。

## 🚀 演示地址

> 线上地址需要你把本仓库推到 GitHub 并按下文“部署”执行后填写。

- **前端访问地址**：`TODO`
- **网关地址（对外入口）**：`http://121.89.91.35:8082/`
- **后端 API 地址**：`http://121.89.91.35:8083/`（通常不直接暴露，推荐只通过网关的 `/api/*` 访问）

## 🧱 技术栈说明

- **后端框架**：Node.js + Express
- **Mock 数据方案**：内存 Store（`backend/src/store.js`），按 `stream_id` 维度隔离票数/辩题/AI 内容
- **网关**：Node.js + Express + `http-proxy-middleware`（将 `/api/*` 统一转发到后端）
- **部署形态**：同机部署（1 台服务器同时运行 gateway + backend；前端可按其原方式部署或同机运行）

## 🔗 项目结构

```
.
├── backend/         # ✅ 新增：独立后端 mock 服务（8083）
├── gateway/         # 中间层网关（8082，对外入口）
├── frontend/        # 原前端项目
├── docker-compose.yml
└── README.md
```

## 🧩 主要接口（Mock Backend）

> 网关开启 `PRIORITIZE_BACKEND_SERVER=true` 时，前端访问 `http://<gateway>/api/...` 会自动转发到后端。

| 功能 | 方法 | 路径 | 描述 |
| --- | --- | --- | --- |
| 健康检查 | GET | `/health` | 后端健康检查 |
| 获取票数 | GET | `/api/votes` `/api/v1/votes` | 返回当前票数与百分比 |
| 用户投票 | POST | `/api/user-vote` `/api/v1/user-vote` | 支持“100票分配制”和“增量投票” |
| 获取辩题 | GET | `/api/debate-topic` `/api/v1/debate-topic` | 返回辩题 |
| 获取 AI 内容 | GET | `/api/ai-content` `/api/v1/ai-content` | 返回 AI 观点列表 |
| 评论 | POST | `/api/comment` | 给 AI 内容添加评论 |
| 点赞 | POST | `/api/like` | 内容/评论点赞 |
| 微信登录（mock） | POST | `/api/wechat-login` | 返回 mock openid/session_key |
| 管理端概览 | GET | `/api/admin/dashboard` `/api/v1/admin/dashboard` | 数据大屏/管理后台的概览数据 |
| 直播流列表 | GET | `/api/admin/streams` `/api/v1/admin/streams` | 流列表 |
| 新增直播流 | POST | `/api/admin/streams` | 新增流 |
| 更新直播流 | PUT | `/api/admin/streams/:id` | 更新流 |
| 删除直播流 | DELETE | `/api/admin/streams/:id` | 删除流 |
| 用户列表（简化） | GET | `/api/admin/users` | 返回 mock 用户 |
| 辩题配置 | GET/PUT | `/api/admin/debate` | 获取/更新辩题配置 |

## 🧪 本地联调（推荐）

### 方式 A：Docker Compose（最省事）

前置：安装 Docker Desktop。

```bash
docker compose up
```

- 网关入口：`http://localhost:8080`
- 后端：`http://localhost:8081`

### 方式 B：本机 Node 运行

```bash
npm run install:all

# 1) 启动后端（8083）
npm run dev:backend

# 2) 启动网关（8082）
# Windows PowerShell 下可先设置环境变量：
# $env:BACKEND_SERVER_URL="http://localhost:8083"
# $env:PRIORITIZE_BACKEND_SERVER="true"
npm run dev:gateway

# 3) 启动前端（按其仓库脚本）
npm run dev:frontend
```

## 🌍 部署建议（同机部署）

你可以选任意平台（例如一台轻量服务器/Render/Railway）。核心是：

- 网关对外暴露一个公网地址（建议挂 80/443）
- 网关环境变量：
  - `BACKEND_SERVER_URL=http://127.0.0.1:8083`
  - `PRIORITIZE_BACKEND_SERVER=true`
- 后端监听 `8083`

如果你选择用进程管理器（pm2/systemd），建议分别守护：

- `node gateway/gateway.js`（8082）
- `node backend/src/index.js`（8083）

## 🧠 开发过程笔记（简版）

- **接口对齐策略**：先从前端 `utils/api-service.js` 与 `server.js` 提取核心路径，再在后端实现等价 JSON 结构，确保页面可演示。
- **网关改造点**：补齐 `http-proxy-middleware` 依赖，并通过 `BACKEND_SERVER_URL + PRIORITIZE_BACKEND_SERVER` 控制把 `/api/*` 统一代理到独立后端。

## 🧍 个人介绍（请你自行填写）

请在此补充你的技术背景、主语言、擅长方向与学习目标。

