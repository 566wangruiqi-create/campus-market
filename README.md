# Campus Market System

校园闲置物品交易系统，采用前后端分离架构：

- 前端：原生 HTML、CSS、JavaScript，可部署到 Netlify。
- 后端：Node.js + Express，提供 REST API。
- 数据库：MySQL 8.0+。
- 鉴权：JWT；密码使用 Node.js `scrypt` 哈希存储。

## 项目结构

```text
campus-market-system
├─ frontend
│  ├─ index.html
│  ├─ assets/css/style.css
│  ├─ assets/js/app.js
│  ├─ assets/js/api.js
│  └─ netlify.toml
├─ backend
│  ├─ package.json
│  ├─ server.js
│  ├─ .env.example
│  ├─ src/db.js
│  ├─ src/routes/auth.js
│  ├─ src/routes/users.js
│  ├─ src/routes/items.js
│  ├─ src/routes/orders.js
│  ├─ src/routes/disputes.js
│  ├─ src/middleware/auth.js
│  ├─ sql/schema.sql
│  ├─ sql/seed.sql
│  └─ sql/migrate_picked_to_completed.sql
├─ .gitignore
└─ README.md
```

## 已实现功能

- 学生/管理员登录和游客浏览
- 商品列表、搜索、分类筛选和商品详情
- 学生发布商品、查看自己的商品和撤销待审核商品
- 管理员审核、下架、恢复商品
- 创建订单和模拟支付
- 卖家放置、买家确认取件后直接完成的订单状态流转
- 交易双方申请争议、管理员处理争议
- 管理员查看、禁用和启用用户
- 管理后台统计数据
- JWT 鉴权、角色权限控制和 MySQL 事务锁定

## 本地运行

### 1. 初始化 MySQL

在 MySQL 客户端中依次执行：

```sql
SOURCE D:/campus-market-system/backend/sql/schema.sql;
SOURCE D:/campus-market-system/backend/sql/seed.sql;
```

也可以直接复制两个 SQL 文件的内容到 MySQL Workbench 执行。

如果数据库来自旧版本，并存在 `picked` 状态订单，再执行：

```sql
SOURCE D:/campus-market-system/backend/sql/migrate_picked_to_completed.sql;
```

### 2. 配置并启动后端

```powershell
cd backend
Copy-Item .env.example .env
npm install
npm start
```

随后根据本机数据库信息修改 `backend/.env`。`.env` 已被 Git 忽略，不会提交。

后端默认地址：`http://localhost:3000`

健康检查：`http://localhost:3000/api/health`

### 3. 启动前端

不要直接双击 HTML，建议通过静态服务器运行：

```powershell
cd frontend
npx serve -l 5500
```

浏览器访问 `http://localhost:5500`。本地环境下 `api.js` 默认请求 `http://localhost:3000/api`。

## 演示账号

| 角色 | 账号 | 密码 |
| --- | --- | --- |
| 学生 | `2024001` | `123456` |
| 管理员 | `admin` | `123456` |

## 部署说明

### 前端 / Netlify

将 Netlify Base directory 设置为 `frontend`。发布前将 `frontend/netlify.toml` 中的：

```text
https://campus-market-api.example.com
```

替换为真实后端域名。

也可以在加载 `api.js` 前设置：

```html
<script>
  window.CAMPUS_MARKET_API_BASE = "https://你的后端域名/api";
</script>
```

### 后端

在 Node.js 托管平台设置 `.env.example` 中列出的环境变量，并确保 MySQL 可从后端服务访问。生产环境必须使用足够长且随机的 `JWT_SECRET`，并把前端域名加入 `CORS_ORIGIN`。

## 主要 API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/auth/login` | 登录 |
| GET | `/api/auth/me` | 当前用户 |
| GET/POST | `/api/items` | 商品列表 / 发布商品 |
| GET | `/api/items/:id` | 商品详情 |
| PATCH | `/api/items/:id/status` | 管理员审核和管理商品 |
| GET/POST | `/api/orders` | 我的订单 / 创建待支付订单 |
| POST | `/api/orders/:id/pay` | 模拟支付 |
| PATCH | `/api/orders/:id/status` | 订单状态流转 |
| POST | `/api/disputes` | 申请争议 |
| GET | `/api/disputes` | 管理员查看争议 |
| PATCH | `/api/disputes/:id/resolve` | 管理员处理争议 |
| GET | `/api/users` | 管理员查看用户 |
| PATCH | `/api/users/:id/status` | 管理员启用/禁用用户 |
