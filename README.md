# Fengliu Capture · 风柳手机收集箱（轻 App / PWA）

原生 ES Module 模块化静态小项目，零构建步骤直接部署到 GitHub Pages（`https://liukaiyang11.github.io/fengliu-capture/`），支持安卓桌面全屏安装与系统分享菜单唤起。

## 目录结构

```text
capture-pwa/
├── index.html             # 极简 HTML 骨架（无内联样式与业务逻辑）
├── manifest.json          # PWA 清单（standalone + share_target）
├── sw.js                  # Service Worker 离线缓存（v5）
├── icon.svg               # 风柳骑士 App 图标
├── styles/
│   └── app.css            # 风柳暖纸亮色 / 深邃暗色 Design Tokens 与样式
└── src/
    ├── main.js            # 入口、事件绑定、Tab 路由持久化、分享参数承接
    ├── state.js           # localStorage 配置、离线暂存箱、X 缓存与 Toast
    ├── theme.js           # 亮/暗/跟随系统主题 + 顶部状态栏 theme-color 联动
    ├── icons.js           # 抖音 / 小红书 / X / 知乎 / B站 / Idea SVG 徽标
    ├── parser.js          # 口令清洗、平台/形态识别、fxtwitter 实时 X 标题与正文解析
    ├── voice.js           # Web Speech API 语音实时转文字
    ├── github.js          # GitHub Issues REST API 封装
    └── views/
        ├── capture.js     # Tab 1：收集首页（贴链接主屏 + 随手 Idea 次屏）
        ├── queue.js       # Tab 2：收集队列（点击卡片看详情抽屉 + 事后补批注 + 撤回）
        └── settings.js    # Tab 3：我的与设置（仓库连通测试 + 主题切换 + 离线补发）
```

## 部署

在仓库根目录执行：

```bash
./scripts/deploy_capture.sh
```
