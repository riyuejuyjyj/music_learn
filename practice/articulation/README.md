# 呼吸和口形跟练

直接打开 index.html 即可播放。保留同目录的五个 MP4 和三个 JPG。vowels.mp4 是 15 秒合辑，u.mp4、a.mp4 和 ua.mp4 分别是呜、啊和连续过渡。画面内的进度以合辑为准。播放器不访问摄像头、麦克风或网络。

## 腹部怎么用

breathing.mp4 为 20 秒的穿衣躯干局部动画，呼吸随时间驱动下肋和腹部网格变化。两个标记指向手掌轻放的位置。4–9 秒轻吸后发「嘶」，11–16 秒换气后轻唱「呜」。最后恢复自然呼吸。时长和动作幅度仅用于演示。声音为合成示范。

练习思路参考 [Frimley Health NHS 的呼吸与发声练习](https://www.fhft.nhs.uk/patients-and-visitors/patient-information-library/breath-support-connecting-your-breath-your-voice)。用手感受动作，听声音能否轻松连贯。气不够就缩短练习，不必做满时长。

## 示范范围

头部采用三维网格，嘴唇和下巴使用表情形变。侧面用同一模型叠加简化声道和三维舌面。声带由浅色图形示意，每秒演示两个开合周期。光点只表示呼气方向。发音使用随时间变化的共振峰合成，未采集真人声音。口形和内部动作没有经过真人影像配准或声乐专家校验。

普通话舌位参考[深圳大学普通话水平测试站](https://putonghua.szu.edu.cn/info/1014/2854.htm)。发声原理参考 [NIDCD](https://www.nidcd.nih.gov/news/multimedia/how-does-human-body-produce-voice-and-speech-text-version)。

## 重新渲染

在项目根目录的 node_modules/.anatomy 下保留以下两个未解压的 ZIP。普通播放无需下载这些资源。

- mh.zip 来自 [MakeHuman](https://github.com/makehumancommunity/makehuman/archive/refs/heads/master.zip)。本片仅取 base.obj、成人女性及嘴部的 .target 数据，文件头标明 CC0。样片使用的压缩包 SHA-256 为 D1EDA624CC0F5A13F23AC6A938FC3DD58F0819121BA086D6D98DAF89A758F486。上游 master 会更新。
- skin.zip 来自 [Natural female skins CC0 包](https://static.makehumancommunity.org/assets/assetpacks/skins01.html)，使用 onlytheghosts 的 皮肤贴图（文件名 young_eurasian_female_diffuse.png）。[下载压缩包](https://files.makehumancommunity.org/asset_packs/skins01/skins01_cc0.zip)。SHA-256 为 7495AB99287053BD19FF1636114E64B608994D9F7437FEA6CC75EA387F96DBA9。

本机使用 Windows、微软雅黑、OpenGL 3.3 及 Python 3.13。进入 practice/articulation 目录执行下方命令会重新生成并覆盖视频和封面。

```powershell
uv run --no-project --python 3.13 --with numpy==2.4.3 --with scipy==1.17.1 --with "opencv-python>=4.13" --with Pillow==12.1.1 --with moderngl==5.13.0 --with imageio-ffmpeg==0.8.2 python render.py
```
要单独生成呼吸动画，将上面的 render.py 换成 breathing.py。呼吸动画使用程序生成的衣服网格，无需两个 ZIP 文件。
