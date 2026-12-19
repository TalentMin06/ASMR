# 资源来源与许可说明

- [角色多角度设计](character.webp) 与 [温泉空间设计](onsen.webp) 为本项目制作的生成式美术概念图，只用于设计参考。它们不参与游戏场景渲染。
- `public/fuji.webp` 是早期版本的雪夜远景，现已停止请求，保留原文件。
- `tools/winter/` 下的 `clouds.webp`、`peak.webp`、`cedars.webp`、`grove.webp`、`houses.webp` 为本项目使用 OpenAI 图像生成工具制作的分层原画，经 WebP 压缩。使用遵循适用的 OpenAI 服务条款。参考图只用于构图和色彩指导。没有从其他游戏或网络图库提取素材。
- `public/satoyama.webp` 是 `tools/winter/paint.mjs` 将上述原画与程序绘制的山脊、树林、雾、窗灯、雪坡等合成的透明图集。各景层单独取样和位移。雪花由项目的 GPU 着色器绘制。
- 室内建筑、温泉、毛绒水豚、配饰、粒子、木纹、岩石及水面由 src/art 中的原创几何、纹理和着色器实现。角色资源在 capybara.ts 中定义，build 负责构型，rig 复用变换层级，Capybara.update 驱动姿势。没有外部模型或付费素材包。图标与标志由 SVG 路径绘制。
- public/onsen.mp3 为项目原创固定混音，72 秒，32 kHz，双声道，160 kbps。tools/sound.py 包含手写和弦、音符、音色合成及流水噪声处理，使用固定种子。无外部录音、采样、曲库、机器学习或实时作曲。需要重制时在有 NumPy、SciPy 和带 libmp3lame 的 FFmpeg 的环境中执行 `python tools/sound.py`。这会覆盖音频文件，普通构建不执行该步骤。
- Fredoka 与 Nunito 由 Fontsource 提供，字体适用 SIL Open Font License 1.1，随网页分发原文 [Fredoka](../public/fredoka-license.txt) 和 [Nunito](../public/nunito-license.txt)。允许商业使用，二次分发请保留许可及版权声明。
- Three.js 与 ws 采用 MIT 许可，原文分别见 [Three.js](../public/three-license.txt) 和 [ws](../public/ws-license.txt)。构建工具、测试工具和编解码器分别适用其原有许可。依赖版本记录于 package-lock.json。

## 雪景制作和调节

在项目根目录用 Node 22.18 以上版本、项目自带的 Playwright 和 Chromium 执行 `node tools/winter/paint.mjs`。可用环境变量 `CHROMIUM` 指定可执行文件。该步骤只在改画时运行，覆盖 `public/satoyama.webp`。普通构建直接使用提交的图集。图像编码结果可能随浏览器版本略有差异。

- `src/art/winterTerrain.ts` 统一定义画幅、图集尺寸、留边和各景层采样区。设计坐标为 1768 × 889，窗台在第 338 行左右。
- `tools/winter/paint.mjs` 的 `buildings` 依次是长屋、合掌屋、带侧翼住宅、双层旅舍、仓房、山墙木屋、错层住宅、大厅和小木屋。条目包含原画裁切框与窗格相对坐标。两次 `terrace` 调用分别传入雪坡控制点和房屋布局，每栋依次填写原型索引、横坐标、宽度、亮度。房基、檐下阴影、窗灯及门前积雪与雪坡一起烘焙。树高、雪堆及雾的细节由固定种子生成。
- `src/art/winterLandscape.ts` 的 `layers` 控制深度、视差、漂移、雾强度和裁剪。移动树木或山脊后检查 `clip` 和 `cards` 的近景裁剪范围。三批网格按远、中、近雪的深度分隔，调节深度时保持绘制顺序一致。宽屏固定景观及云雾，仅雪花飘动，窄屏只读取已有摄像机平移。
- `src/art/snowfall.ts` 的 `snowSettings` 包含数量上限、种子、风力与阵风幅度，以及各层高低画质数量、尺寸、透明度、速度、摆幅、虚化比例和视差系数。低画质仍使用三层雪，省去高处的雾并调整图集的 mip 采样。画幅之外的粒子会被裁去。
- 对本地生产构建执行 `SOAK_SECONDS=150 node tests/winter.mjs http://127.0.0.1:3001/` 可测试行走、停步、视差、画质切换及资源使用。对上一版几何雪山运行相同脚本时加 `BASELINE=1`。测试需要单独的本地房间，不要指向多人在线的生产服务器。
