# Capybara ASMR Room 资源来源与许可说明

- [角色早期概念图](character.webp) 与 [温泉空间设计](onsen.webp) 为本项目制作的生成式美术概念图，只用于设计参考。它们不参与游戏场景渲染。
- [当前水豚四视图](character-plush.webp) 由游戏模型在中性灯光下渲染。`src/art/capybara.ts` 沿用 `7b52bec` 的程序化绒毛角色，在脸颊处增加局部补光，口鼻使用单独的暖棕色材质。启动页和游戏内共用模型与配饰锚点。
- [D 批角色试稿](character-matte.webp) 记录了根据项目方转面参考图制作的模型，现仅作历史存档。游戏未打包参考图或导入外部角色模型。项目方应保留参考图来源与使用权限记录。
- `public/mark.svg` 保留原头像和水纹，以 SVG 路径绘制折叠毛巾。页签图标使用其 `#icon` 版本。启动页使用 `src/art/accessories.ts` 中的 Onsen Towel。`public/og-cover.webp` 由新版游戏场景、项目标志与标题排版生成，尺寸为 1200 × 630。
- `public/fuji.webp` 是早期版本的雪夜远景，现已停止请求，保留原文件。
- C1 使用 `tools/winter/alpine.webp`（阴云和富士山）、`ridges.webp`（三幅森林山脊）、`sugi.webp`（雪松、落叶树和灌木）、`minka.webp`（九种住宅和仓房）。这四张分层原画由 OpenAI 图像生成工具根据用户提供的画面参考为本项目生成，转为 WebP，使用遵循适用的 OpenAI 服务条款。没有使用网络图库或第三方游戏素材。原有的 `clouds.webp`、`peak.webp`、`cedars.webp`、`grove.webp`、`houses.webp` 来自同一工具，保留供历史版本使用。
- `public/satoyama.webp` 由 `tools/winter/paint.mjs` 离线制作。图集有八个独立采样区，雾带复用两次，三个批次的景片与三层 GPU 雪花交错渲染。游戏无需请求原画。
- `src/art/satoyama-start.webp` 是雪景的轻量首屏图集，完整版就绪前使用。室内建筑、温泉、配饰、粒子、木纹、岩石及水面由 `src/art` 中的几何、纹理和着色器实现。

## 音乐

项目方确认以下五首 ASMR 音乐由本人使用 AI 工具生成并提供。曲目表位于 `src/audio.ts`，运行文件由提交 `f60ebd7` 加入。原始 WAV 名称用于追溯来源。

| 曲名 | 运行文件 | 原始文件 |
| --- | --- | --- |
| Night Harp | `public/music/harp.mp3` | 温泉ASMR_2竖琴夜岩山风.wav |
| Wood Bath | `public/music/wood.mp3` | 温泉ASMR_1钢片琴木质汤屋.wav |
| Soft Rain | `public/music/rain.mp3` | 温泉ASMR_3水晶风铃细雨.wav |
| Campfire | `public/music/fire.mp3` | 温泉ASMR_4钢琴篝火.wav |
| Moon Notes | `public/music/notes.mp3` | 温泉ASMR_音符全曲分散版.wav |

目前未核验生成平台、生成时的账户方案和适用条款。正式发布前需留存相应记录，并核对网页播放、随游戏分发和商业使用的许可范围。此处仅记录来源，未对独占权作出认定。

早期固定混音 `public/onsen.mp3` 对应离线合成脚本 `tools/sound.py`，已不在当前播放列表中。普通构建不重制音频。

## 互动环境音

两段循环录音由项目方提供，按原始 44.1 kHz 双声道、完整时长转为 192 kbps MP3。转码时仅调整整体增益以留出峰值余量。音频来源及授权记录由项目方留存。

| 触发物 | 原始文件 | 运行文件 | 转码增益 |
| --- | --- | --- | --- |
| 公共池后方两盏灯笼 | 篝火ASMR_火星轻响版_循环.wav | `public/music/ambience/embers.mp3` | −3.5 dB |
| 右下角茶壶 | 泉水咕嘟ASMR_3分钟_循环.wav | `public/music/ambience/spring.mp3` | −2 dB |

两段环境音在首次点击对应物件时按需加载。可在 `src/audio.ts` 的 `ambience` 中调整各自的播放音量。五首背景音乐维持原有曲序及循环方式。

## 第三方软件与字体
- Fredoka 与 Nunito 由 Fontsource 提供，字体适用 SIL Open Font License 1.1，随网页分发原文 [Fredoka](../public/fredoka-license.txt) 和 [Nunito](../public/nunito-license.txt)。允许商业使用，二次分发请保留许可及版权声明。
- Three.js 与 ws 采用 MIT 许可，原文分别见 [Three.js](../public/three-license.txt) 和 [ws](../public/ws-license.txt)。[第三方声明](../THIRD_PARTY_NOTICES.md) 也列出 Three.js 内含的 Earcut 与客户端使用的 Vite 预加载兼容代码。构建工具、测试工具和编解码器分别适用其原有许可。依赖版本记录于 package-lock.json。

## 雪景制作和调节

在项目根目录用 Node 22.18 以上版本、项目自带的 Playwright 和 Chromium 执行 `node tools/winter/paint.mjs`。可用环境变量 `CHROMIUM` 指定可执行文件。该步骤只在改画时运行，覆盖 `public/satoyama.webp`。普通构建直接使用提交的图集。图像编码结果可能随浏览器版本略有差异。

- `src/art/winterTerrain.ts` 统一定义画幅、图集尺寸、留边和各景层采样区。设计坐标为 1768 × 889，窗台在第 338 行左右。
- `tools/winter/paint.mjs` 中的 `ridge` 将原画的林线贴合手工标定的山势，`canopy` 叠加缩小的雪松树冠和随坡度变化的明暗。`buildings` 依次为长屋、侧门小屋、双层民居、附翼住宅、暗仓、合掌屋、带门廊的大屋、连棚木屋和双山墙住宅。两次 `terrace` 分别设定远近雪坡，每栋房屋条目为原型索引、横坐标、宽度。窗光在缩小前按原画的暖色窗格调节。房基、阴影和门前积雪与所属雪坡一起烘焙。树木及雾的细节使用固定种子。
- `src/art/winterLandscape.ts` 中的 `layers` 控制深度、视差、漂移、雾强度和裁剪。移动树木或山脊后检查 `clip` 和 `cards` 的近景裁剪范围。每次调整相机投影或实际平移时，`pan()` 从正交相机读取可见宽度与横坐标。全景时视差归零，裁切时景片与雪花按同一个相机位移和各自的系数移动。云雾和飘雪的动画只依赖时间。
- `src/art/snowfall.ts` 的 `snowSettings` 包含数量上限、种子、风力与阵风幅度，以及各层高低画质数量、尺寸、透明度、速度、摆幅、虚化比例和视差系数。低画质仍使用三层雪，省去高处的雾并调整图集的 mip 采样。画幅之外的粒子会被裁去。
- 对本地生产构建执行 `SOAK_SECONDS=150 node tests/winter.mjs http://127.0.0.1:3001/` 可测试行走、停步、视差、画质切换及资源使用。对上一版含角色视差的雪景运行相同脚本时加 `BASELINE=1`。测试需要单独的本地房间，不要指向多人在线的生产服务器。
