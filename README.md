# Capybara Onsen · 水豚温泉

单场景多人温泉小游戏。点 **Enter Onsen** 开始播放 72 秒的原创立体声音轨，并进入真实的 WebSocket 房间。入口处戴橘子的水豚是造型预览，进入后首次到访者从经典款开始。房间没有机器人，最多容纳 10 个同时连接的客户端。

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/TalentMin06/ASMR)

首次发布请看 [Cloudflare 部署](#cloudflare-部署)。部署完成后，通过[邀请链接](#邀请朋友)和朋友进入同一个房间。

![实机入口](docs/entry.jpg)

## 本地运行

建议用 Node.js 24 LTS 和 npm。Node 直接执行可擦除类型的 TypeScript，运行游戏最低版本为 22.18，Cloudflare 工具要求 22.19 或更新版本。运行时无需自备数据库、API 密钥、CDN、Python 或独立音频服务。

```sh
npm ci
npm run dev
```

从项目根目录启动。用支持 WebGL 2、Web Audio 和 WebSocket 的浏览器访问本机 5173 端口的根路径。开发模式在同一 HTTP 服务上挂载 Vite 中间件，修改服务端或共享规则后重启。测试手机时可以使用同一局域网内开发机的地址。请勿把开发服务器直接暴露到公网。

## 玩法

- 点击木平台或石板自动寻路，或用 WASD、方向键移动。窄屏横向滑动看两侧，点目的地后镜头恢复跟随。
- 左后和右前是单人池，左前和右后是双人池，中央公共池有四个位置。点池面选择最近的空位。双人池的两位玩家都坐稳后才自动相靠。
- 点击 **Leave Pool**、移动、选另一个池或点配饰均可离池。走向池子的过程中，选其他目的地会取消原预留。
- 右侧木架上可选橘子、毛巾、嫩芽、花、小黄鸭、草莓、眼镜、针织帽和雪人，最下方空托盘恢复经典款。每次佩戴一件。可多人共用。
- **Say Hi** 和 **Send Love** 向同房间所有人显示短暂动作，无音效、聊天或邀请。
- 右上角调节总音量、静音、全屏和设置。设置中可切换昵称和画质，临时隐藏其他玩家或举报。浏览器不支持全屏 API 时会隐藏全屏键。
- 配饰、总音量、静音、昵称显示及画质保存到本机 localStorage 的 `onsen:v1`。关闭本地存储仍可玩。临时屏蔽仅对当前页面生效。

## 邀请朋友

1. 在对外开放的游戏站点上点右上角齿轮，选 **Create private room**。已入场的玩家会离开原房间，音频继续播放。
2. 点 **Copy invite link**，将完整链接发给朋友。若浏览器不允许写剪贴板，手动复制弹出的文本框中的链接。
3. 朋友打开链接，看到 **Private room** 后点 **Enter Onsen**。默认匹配不会加入这个房间。无需登录，房间最多 10 人，包括发起人。满员时等待空位再刷新，系统不会把朋友送到其他房间。
4. 点 **Return to public onsen** 返回公共温泉。发起人离开不影响留在房间的朋友。

![复制邀请链接](docs/invite.png)

链接中的 `#room=` 后面是 128 位随机房间标识。它通过 WebSocket 加入消息传给服务器，不进入网页请求路径。**任何得到链接的人都能进入**，请勿公开转发。最后一人离开时释放房间状态，之后同一链接仍可重新聚集。想换链接可先回公共温泉再创建新房。云工作区的个人预览仍需所有者认证，创建房间不会移除这层访问限制。

## Cloudflare 部署

1. 点 [Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/TalentMin06/ASMR)，登录 Cloudflare 并按页面提示连接 GitHub。选择 **Workers Free**。若提示升级或绑卡，先退出并检查所选套餐。
2. 部署按钮会复制源仓库。为新仓库和 Worker 选择可用的名字，例如 `capybara-onsen-live`。保留 `ONSEN` 绑定。页面若显示构建与部署命令，分别使用 `npm run build` 和 `npm run deploy`。点 **Create and deploy** 或 **Deploy**。
3. 成功后打开 Cloudflare 显示的生产地址，通常以 `.workers.dev` 结尾。打开该地址下的 `/healthz` 应显示 `ok`。回到主页，按上面的步骤复制邀请链接。用另一个浏览器打开完整链接并进场，两边应显示 **2 online**。

如需直接跟随原仓库更新，可在 Cloudflare 的 **Workers & Pages** 中创建 **Worker**，导入 `TalentMin06/ASMR` 的 `main` 分支，选择仓库根目录并使用上述命令。已有部署时更新已连接的仓库即可。命令行方式可在已登录的开发机上依次运行 `npm ci`、`npm run build` 和 `npm run deploy`。

静态文件来自 `dist/`，同域 `/live` 由 Worker 转发到一个 SQLite 类型的 Durable Object，所有地区共用同一组房间。房间、位置和重连信息只在内存中保留，发布新版本或实例重启后会重置。最后一人退出后模拟计时器停止。举报以 `report:` 开头的键保存到该对象的存储里，内容为时间与两个匿名 ID。运营方应按需清理。当前单实例配置适合小规模同玩，免费额度用完可能暂时无法连接。详见 [Cloudflare 部署按钮](https://developers.cloudflare.com/workers/platform/deploy-buttons/) 和 [Durable Objects 免费额度](https://developers.cloudflare.com/durable-objects/platform/pricing/)。

## Render 部署

[在 Render 控制台创建 Capybara Onsen](https://dashboard.render.com/blueprint/new?repo=https://github.com/TalentMin06/ASMR)

1. 登录 Render。若页面显示没有 Blueprint 实例，点 **+ New Blueprint Instance**。已有对应服务时，请先查看 **Projects** 中该服务的部署记录，避免重复创建。
2. 连接 GitHub 并选择 `TalentMin06/ASMR`。如果列表没有该仓库，请在 GitHub 的 Render 应用授权中允许访问 ASMR。
3. 选择 `main` 分支和根目录的 `render.yaml`。如需填写 Blueprint 名称，可用 `capybara-onsen`。
4. 核对计划中只有一个新加坡区域的免费 Docker Web Service，点击页面上的部署确认按钮。等状态变成 **Live**，打开服务提供的 HTTPS 网址，检查 `/healthz` 和两端入房。

免费服务闲置时可能休眠，首次访问需等待唤醒。配置关闭了自动部署，后续更新要在控制台手动部署新提交。免费容器的本地举报日志会在实例替换时丢失，长期运营请配置持久化日志。

## Node 和 Docker 部署

```sh
npm ci
npm run build
npm start
```

构建时执行严格类型检查和 Vite 打包。运行时保留 `package.json`、`dist/`、`server/`、`shared/` 和生产依赖。可以用 `npm ci --omit=dev` 安装运行依赖。单进程同时提供静态文件、`GET /healthz` 和 `/live` WebSocket，仅发布静态目录无法联机。

| 可选进程变量 | 默认 | 用途 |
| --- | --- | --- |
| HOST | 0.0.0.0 | 监听地址 |
| PORT | 5173 | HTTP 和 WebSocket 共用端口 |
| PUBLIC_ORIGIN | 依据 Host 头判断 | 指定浏览器来源，例如 https://onsen.example.com，不带末尾斜线 |
| REPORT_FILE | reports.log | 举报 JSON 行日志。容器内为 /data/reports.log，父目录需可写 |

通过宿主机进程管理器或容器注入变量。服务端不自动读取 .env。Docker 部署可执行以下命令。

```sh
docker build -t capybara-onsen .
docker run --rm -p 5173:5173 -v onsen-data:/data capybara-onsen
```

若构建网络需要额外信任组织代理 CA，使用 BuildKit 的 `--secret id=proxy_ca,src=/path/to/ca.pem` 作为构建选项。只在安装依赖时挂载，保留 TLS 验证。

对外服务建议在域名根路径用 HTTPS，并将 HTTP 与 WebSocket 代理到**同一个 Node 进程**。以已配置 TLS 的 Nginx 为例。

```nginx
location / {
    proxy_pass http://127.0.0.1:5173;
    proxy_http_version 1.1;
    proxy_set_header Host $http_host;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 75s;
}
```

用健康检查确认返回 ok，再用两台设备加入验证房间人数、动作和断线清理。房间存储在进程内，重启会清空。多进程或跨主机扩容前需要增加房间路由及共享协调。公网运营时还需按流量配置反向代理连接数限制、日志保留及人工审核。举报只写时间与两个匿名 ID，没有自动封禁或外部上报。

## 验证

```sh
npm test
npm run build
npm run test:browser
```

浏览器测试需要 Chromium。默认先尝试 /usr/bin/chromium，可设置 CHROMIUM 指定浏览器可执行文件，或运行 `npx playwright install chromium`。测试会启动隔离端口，默认 4385，可用 TEST_PORT 更改。测试需等到一轮音频实际播放完毕。进度、帧率输出到控制台，截图写入 test-results。

验证 Cloudflare 版本时，先运行 `npm run build` 和 `npm run deploy -- --dry-run`，后者只在本地检查打包。再运行 `npm run dev:worker -- --ip 127.0.0.1 --port 8787`，保持该进程运行。在第二个终端依次运行以下命令。测试使用本地 Worker 和本地对象存储，测试期间请保持测试房间内没有其他玩家。

```sh
TEST_WORKER_PORT=8787 npm test
TEST_WORKER_PORT=8787 npm run test:browser
```

- 房间测试覆盖全部池位间往返、配饰架路径、10 个座位、输入校验、限频、预留冲突和超时、换池、入池中途退出。
- WebSocket 测试从独立进程连接真实服务，检查来源校验、状态同步、举报文件、匿名重连、专属房间隔离及满员拒绝。
- Playwright 使用两个独立浏览器上下文，其中一个模拟触屏。创建专属房间并将复制的链接交给第二个浏览器，通过输入和接收的网络帧检查同房、移动、单人独占、双人依偎与解除、公共池、动作、配饰同步、刷新恢复、音频和竖屏操作。另接 8 个 WebSocket 测试连接及第 11 个分流连接。测试连接仅由测试脚本创建。
- 人工复验时在两个不同浏览器打开同一服务，选左前双人池的两侧，分别挥手、送心、离池；再在右后双人池测试断开连接。对照 [双客户端实机截图](docs/pair.png)。在真实桌面和移动 GPU 上记录设备、浏览器版本、分辨率、画质和满房帧率，再评估 60/30 FPS 目标。

## 代码与资源

| 位置 | 说明 |
| --- | --- |
| shared/world.ts | 五个池的几何与十个泡汤位、配饰表、客户端和服务端协议 |
| server/index.ts | Node HTTP、WebSocket、同源校验、心跳、举报文件 |
| worker/index.ts、wrangler.jsonc | Cloudflare 入口、WebSocket 同源校验、静态资源和 Durable Object 配置 |
| server/lobby.ts | 两种运行环境共用的自动分房、邀请、匿名重连、限频和模拟时钟 |
| server/navigation.ts | 扩张障碍物的可行走网格、最短路、视线简化及键盘滑移 |
| server/room.ts | 30 Hz 权威模拟、15 Hz 变化同步、预留和状态转换 |
| src/scene.ts | 正交镜头、触点投射、动态飘雪、灯光、角色呈现 |
| src/art/ | 建模工具、纹理、建筑、配饰、角色绑定与动画、水面着色器、实例化、深度缓存 |
| src/main.ts、src/network.ts、src/audio.ts | 输入和 UI、本地设置、重连、固定音频循环 |
| public/、tools/sound.py | 窗外远景、音频、标志、许可文件及离线音轨制作脚本 |
| docs/ | 概念设计、实机截图及资源来源 |
| tests/ | 房间逻辑、真实网络和浏览器验收 |

角色和家具采用代码生成的三维网格。角色使用共享分层关节、锚点和程序动画。窗外富士山为固定全景纹理，飘雪单独渲染。房内静态模型生成颜色与深度缓存，动态水面、角色、蒸汽、果实和交互保留三维空间关系。详见 [资源与授权](docs/ASSETS.md)。

## 本次验证记录

在 Linux 云环境、Node 24.22.3、Chromium 156 上通过生产构建、7 个 Node 测试和独立双浏览器上下文验收。截图来自运行中的 WebGL 游戏。另见 [触屏竖屏截图](docs/portrait.png)。Docker 镜像已实测启动，健康检查、主页、MP3、WebP 以及 WebSocket 入房通过。

满房验证使用两个 832×490 浏览器视口和 8 个额外协议客户端，另一个连接验证分流。该云机有 4 核 CPU 配额，无硬件 GPU。两次优化后的 Chromium 软件渲染测试分别记录到约 8.1 和 5.5 次动画帧回调/秒。该数据受同机负载影响，未达到目标。尚未验证真实移动设备、桌面 GPU 帧率、长时公网稳定性或跨浏览器听感。音频验证包括实际解码时长、单一音源的循环标志和播放时钟跨过完整周期。
