# 资源来源与许可说明

- [角色多角度设计](character.webp) 与 [温泉空间设计](onsen.webp) 为本项目制作的生成式美术概念图，只用于设计参考。它们不参与游戏场景渲染。
- public/fuji.webp 是本项目使用 OpenAI 图像生成工具制作的固定雪夜远景，经 WebP 压缩。图像使用遵循适用的 OpenAI 服务条款。没有从参考游戏提取图片或代码。
- 室内建筑、温泉、毛绒水豚、配饰、粒子、木纹、岩石及水面由 src/art 中的原创几何、纹理和着色器实现。角色资源在 capybara.ts 中定义，build 负责构型，rig 复用变换层级，Capybara.update 驱动姿势。没有外部模型或付费素材包。图标与标志由 SVG 路径绘制。
- public/onsen.mp3 为项目原创固定混音，72 秒，32 kHz，双声道，160 kbps。tools/sound.py 包含手写和弦、音符、音色合成及流水噪声处理，使用固定种子。无外部录音、采样、曲库、机器学习或实时作曲。需要重制时在有 NumPy、SciPy 和带 libmp3lame 的 FFmpeg 的环境中执行 `python tools/sound.py`。这会覆盖音频文件，普通构建不执行该步骤。
- Fredoka 与 Nunito 由 Fontsource 提供，字体适用 SIL Open Font License 1.1，随网页分发原文 [Fredoka](../public/fredoka-license.txt) 和 [Nunito](../public/nunito-license.txt)。允许商业使用，二次分发请保留许可及版权声明。
- Three.js 与 ws 采用 MIT 许可，原文分别见 [Three.js](../public/three-license.txt) 和 [ws](../public/ws-license.txt)。构建工具、测试工具和编解码器分别适用其原有许可。依赖版本记录于 package-lock.json。
