<p align="center">
  <img src="docs/screenshots/logo.png" alt="YESpomo Logo" width="84" />
</p>

# YESpomo

简体中文 | [English](README.en.md)

[![CI](https://github.com/1Beyond1/YESpomo/actions/workflows/ci.yml/badge.svg)](https://github.com/1Beyond1/YESpomo/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

沉静落笔，向岸而行。作为 [YESword](https://github.com/1Beyond1/YESword) 的姊妹应用，采用统一温润人文极简美学打造的自托管跨端考研番茄钟、书桌白噪音时钟与复盘陪伴 Web / PWA 应用。

作者与维护者：[1Beyond1](https://github.com/1Beyond1) · [公开仓库](https://github.com/1Beyond1/YESpomo) · [更新记录](CHANGELOG.md)

**当前版本 v0.3.1**：面向电脑、平板（书桌常驻时钟）与手机三端浏览器及 PWA 使用，内置防后台休眠漂移的 Web Worker 精密计时引擎、番茄/正计时/考场模考三模式与桌面全键盘快捷键、多端云同步 DIY 自定义壁纸与组件外观工坊（机械表盘环 / 封面大数字 / 复古翻页钟、卡片材质、6 套莫兰迪主题色与模块自由开关）、零外部依赖 Web Audio 多轨白噪音与柔和提示音、考研倒计时与科目清单内联管理、16 周热力图联动复盘与周报平衡洞察、高清极简打卡海报导出、双人安静自习室与暖心轻互动，以及全量 JSON 数据备份与 Docker Compose + Caddy 单机部署。

## 界面预览

### 日间羊皮纸 · 考研专注画布

以暖调羊皮纸、机械刻度进度环与等宽无抖动数字呈现专注节律，顶部轻柔展示研友今日寄语，左侧栏常驻考研倒计时与今日专注目标进度，一键直达白噪音混音台与书桌全屏模式。

![日间羊皮纸考研专注画布](docs/screenshots/focus-light.png)

### 深焙暖炭 · 夜间沉浸模式

一键切换低蓝光暖炭暗夜界面，保留清晰的文字对比度与陶土色/鼠尾草绿视觉焦点，适合晚自习与书桌弱光环境长时间常驻。

![深焙暖炭夜间模式](docs/screenshots/focus-dark.png)

### 外观定制工坊 · DIY 壁纸与复古翻页时钟

支持上传本地图片云端同步或选择 6 套内置氛围壁纸，并可实时自由切换主时钟样式（机械表盘环 / 封面大数字 / 复古翻页钟）、轻盈磨砂材质与 6 套莫兰迪主题强调色。

![外观定制与复古翻页时钟](docs/screenshots/focus-custom.png)

## 核心能力

### 1. 防休眠精密计时与考研三模式

- **后台零漂移引擎**：采用内联 Web Worker 脉冲与绝对时间戳 (`endsAt` / `startedAt`) 计算，配合 `visibilitychange` 切回校准与状态持久化，切标签页查资料、刷新页面或平板锁屏返回均精准续接；浏览器标签页标题同步展示实时倒计时。
- **适配考研节奏的三计时模式**：内置番茄专注（快捷切换 `25/5` 轻量热身、`50/10` 考研刷题、`45/10` 课堂节奏、`90/15` 深度攻坚与长休循环）、自由正计时（刷整套真题不被打断）以及全真模考定时（`180 / 120 / 90` 分钟）。
- **沉浸式全屏书桌时钟与快捷键**：一键进入极简桌面时钟模式并自动申请 `Screen Wake Lock` 防息屏，支持与浏览器系统级全屏解耦（方便笔记本/iPad 分屏刷题与看网课）；桌面端支持 `Space` 启停、`F` 全屏、`M` 开关白噪音、`1–4` 切科目、`?` 查看快捷键。

### 2. 零外部依赖 Web Audio 提示音与多轨白噪音

- **本地实时合成白噪音**：无需加载外部大音频 CDN，基于 Web Audio API 实时生成「窗外微雨 / 书房暖噪 / 壁炉微响 / 静谧粉噪」4 轨自然声景，支持独立滑块自由叠混与平滑淡入淡出。
- **温润结束提示音与桌面通知**：内置「温润颂钵 / 轻木竹磬 / 柔和钢琴 / 静音」4 档提示音（支持音量调节与试听），专注结束自动弹窗引导一句轻复盘并无缝切入休息。

### 3. 考研倒计时、备考清单与多维统计海报

- **考研科目与任务联动**：新账号默认预置低饱和大地色考研四科（数学 / 英语 / 专业课 / 政治），支持科目与待办完整内联编辑、周目标进度条、预计番茄数、优先级、一键「去专注」、清空已完成与线下刷题手动补录。
- **周报洞察、热力图联动与高清打卡海报**：内置近 7 日环比周报与科目平衡建议、16 周陶土色专注热力图（点击任意日期直接筛选当日专注足迹与复盘）、各科投入占比、近 14 日趋势、按客户端时区精准校准的 24 小时高效黄金时段分析，以及纯前端 HTML5 Canvas `1080×1440` 日/夜双主题高清极简打卡海报 PNG。

### 4. 双人自习室、暖心轻互动与数据安全

- **轻私密研友陪伴与暖心打气**：每位用户拥有专属 6 位配对码（如 `YP-7K3M`），绑定后可在「安静自习室」查看彼此实时专注状态、今日时长与连签天数，一键送出「递杯热茶 / 点亮台灯 / 提醒休息 / 隔空加油」轻互动，或互留每日温柔寄语（直接呈现在对方专注页顶部卡片）。
- **离线同步、修改密码与 JSON 备份**：采用持久化离线补传队列与 `client_id` 幂等去重，弱网断网不丢记录；支持账号自助修改密码与一键导出完整 JSON 备考数据备份；配备透明圆角与全出血无白边 PWA 图标，支持手机与 iPad 添加到主屏幕全屏使用。

## 本机启动与开发

需要 **Node.js 24.11+（24.x）**，使用 `npm` workspaces 与 `package-lock.json`（后端直接调用 Node 24 原生 `node:sqlite`，无需额外安装数据库或 C++ 编译工具链）：

```sh
npm ci
npm run build -w @yespomo/shared
npm run typecheck
npm test
npm run build
npm start
```

打开 [http://localhost:3002](http://localhost:3002) 即可使用。首次启动会自动建表并初始化内置体验账号（用户名 `demo`，密码 `yespomo123`）与示例研友 `companion`（含 21 天专注记录、热力图与每日鼓励寄语）。运行期数据库默认存放在被 Git 忽略的 `/data/` 目录。

常用开发与检查脚本：

```sh
npm run dev          # 并行启动前后端热重载开发服务（Web: 5174, API: 3002）
npm run dev:api      # 仅启动后端开发服务（Hono + tsx watch）
npm run dev:web      # 仅启动前端 Vite 开发服务（/api 代理到 3002）
npm run typecheck    # 全仓 TypeScript 类型检查（shared + api + web）
npm test             # 运行全量后端 API 集成测试（基于内存 SQLite）
npm run build        # 依次构建 shared、api 与前端生产产物
npm start            # 启动生产服务（单进程同时托管 API 与前端静态资源）
```

## VPS 部署与环境变量

推荐使用 Docker Compose + Caddy 部署自动 HTTPS（PWA 主屏安装、Wake Lock 与桌面通知强依赖 HTTPS），默认端口 `3002` 与 YESword（`3001`）错开，可轻松同机共存：

```sh
cp .env.example .env
# 编辑 .env，设置 YESPOMO_DOMAIN（你的域名）与随机 JWT_SECRET
docker compose up -d --build
```

主要环境变量（完整示例见 [.env.example](.env.example)）：

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `YESPOMO_DOMAIN` | `:80` | Caddy 绑定域名（填已解析域名自动签发 HTTPS，留空默认 HTTP 80） |
| `PORT` | `3002` | 后端服务监听端口 |
| `TZ` | `Asia/Shanghai` | 容器与服务端日志时区 |
| `NODE_ENV` | `development` | 运行环境（容器内固定为 `production`） |
| `JWT_SECRET` | 开发占位值 | JWT 签名密钥（**生产环境务必替换为 ≥32 位强随机字符串**） |
| `INVITE_CODE` | 空 | 可选注册邀请码；留空开放注册，设置后新用户注册须校验 |
| `SEED_DEMO` | 本地 `true` / Docker `false` | 空库首次启动是否注入 `demo` 体验账号（私人 VPS 保持 `false` 即可自动隐藏演示登录入口） |
| `DB_PATH` | `./data/yespomo.db` | SQLite（WAL 模式）数据库文件路径 |
| `WALLPAPER_DIR` | `<DB目录>/wallpapers` | 云同步 DIY 壁纸存储目录（Docker 内默认位于 `/app/data/wallpapers` 持久化卷） |
| `CORS_ORIGIN` | `*` | 跨域允许来源（生产单域名同源托管保持默认或设为具体域名） |
| `WEB_DIST_DIR` | 自动探测 `apps/web/dist` | 前端构建产物目录（存在时由后端直接托管 SPA） |

> 运维提示：
> - 切勿使用 `docker compose down -v` 删除 `yespomo_data` 卷，定期备份卷内 `yespomo.db` 即可完成全站数据备份。
> - 如与 [YESword](https://github.com/1Beyond1/YESword) 部署在同一台服务器并共用 Caddy，可将 `pomo.yourdomain.com { reverse_proxy yespomo:3002 }` 合并到统一网关配置中。

## 项目架构与目录

Monorepo 结构，前后端共享 `@yespomo/shared` 类型、校验规则与考研预设：

```text
packages/shared/   共享 TypeScript 类型、Zod Schema、考研默认科目/预设与日期工具
apps/api/          Hono + Node 24 原生 SQLite API、统计聚合、伴学心跳与集成测试
apps/web/          React 19 + Vite + Tailwind CSS v4 + Framer Motion 前端、计时/白噪音引擎与 PWA 资源
docs/screenshots/  App 图标与 README 界面预览截图
```

- [更新记录](CHANGELOG.md) · [开源协议](LICENSE)

## 开源协议

- YESpomo 项目原创代码采用 [MIT License](LICENSE)，Copyright (c) 2026 1Beyond1。第三方依赖遵循各自的开源许可证。
