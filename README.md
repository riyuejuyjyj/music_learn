# 音准私教 · AI 声乐训练 PWA (`music_learn`)

一款专为「五音不全 / 零基础学唱歌」打造的移动端优先声乐训练 PWA：

- **100% 本地零延迟声学引擎（Web Audio API）**：纯 TypeScript 实现 **MPM (McLeod Pitch Method)** 基频检测（含 RMS 静音门限、清晰度阈值、八度跳变抑制与中值/指数平滑）、柔和多泛音钢琴参考音合成器、节拍器与 60fps 滚动音准雷达（±25 音分翡翠绿达标带）。断网或离线状态均可随时练歌。
- **AI 私人声乐导师全程定制带练**：
  - 3 分钟入学体检（歌唱困扰 + 音域摸底 + 3 音基线试唱）→ 自动生成专属「今日私教课表」；
  - 练前大白话发声/呼吸动作讲解、练中实时音准纠偏口诀与防挫败降难；
  - 练后自动将结构化声学体检报告 JSON（逐音偏差、命中率、稳音抖动、薄弱音程）发送给 OpenAI 兼容大语言模型（如 Qwen4），输出通俗诊断、具体身体纠偏动作，并直接生成可一键运行的下一轮定制处方卡片。
- **四阶段完整训练 + 自动音域移调**：
  - 音域摸底测试（Vocal Range Finder）与安全舒适区自动移调；
  - **L1 单音模唱**（命中 ±25 音分绿带稳住 1.5s 通关）；
  - **L2 音程爬坡**（二度 / 三度 / 五度听辨与模唱）；
  - **L3 五声音阶**（1-2-3-5-6 上下行跟唱）；
  - **L4 简谱短乐句跟唱**（内置 5 首零基础经典短旋律，支持自动/手动升降调、`0.75x / 1.0x` 变速、节拍器）。
- **技术栈**：React 19 + TypeScript + Tailwind CSS v4 + Motion (`motion/react`) + shadcn/ui 组件体系 + Vite + Vitest + Cloudflare Workers Static Assets。

## 快速开始

```bash
# 1. 安装依赖
pnpm install

# 2. 复制环境变量模板（可选：预设默认模型 API 地址；API Key 请在页面「设置」中填入）
cp .env.example .env.local

# 3. 本地开发
pnpm dev

# 4. 运行音高算法与 AI 处方解析单元测试
pnpm test

# 5. 生产构建
pnpm build
```

## 隐私与安全说明

- 所有麦克风音频数据均仅在浏览器本地实时处理，**不上传原始音频**。
- LLM API Key 仅保存在用户当前浏览器的 `localStorage` 中，不硬编码于源码或静态构建包。
- 私有配置（`.env.local`、`wrangler.local.jsonc`）已默认加入 `.gitignore`。
