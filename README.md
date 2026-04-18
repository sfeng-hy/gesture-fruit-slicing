# Gesture Fruit Slicing Project

一个基于浏览器摄像头、MediaPipe Hands 和 Canvas 的手势切水果原型。玩家伸出食指并收起其他手指，通过快速挥动食指生成光刀轨迹来切水果；切到炸弹会触发扣分、音效、震动和全屏爆炸效果。

## 功能特性

- 摄像头实时预览和 MediaPipe Hands 食指追踪。
- 只在“仅食指伸出、其他手指收起”姿态下启用光刀。
- 鼠标和触控 fallback，便于无摄像头环境调试。
- 全屏游戏舞台、分数显示、倒计时和重新开始。
- 水果抛物线运动、轨迹碰撞、连击、炸弹惩罚。
- Web Audio 合成切割音效和炸弹爆炸音效。
- 炸弹命中时的全屏爆炸闪光、冲击波和舞台震动。

## 运行方式

摄像头权限通常要求页面运行在 `localhost` 或 HTTPS 下。不要直接双击打开 `index.html`。

```bash
python -m http.server 8000
```

然后访问：

```text
http://localhost:8000
```

点击“开始游戏”，允许浏览器摄像头权限即可体验。若 MediaPipe 或摄像头不可用，可按住鼠标拖动进行切割测试。

## 手势操作

```text
只伸出食指，其余手指收起：启用光刀
快速移动食指：切水果
切到水果：加分并播放切割音
切到炸弹：扣分并触发爆炸效果
```

## 项目结构

```text
index.html                  页面入口
src/game.js                 游戏循环、手势识别、碰撞、音效和特效
src/styles.css              全屏布局、HUD、爆炸动画和视觉样式
fruit-slicing-design.md     手势切水果设计文档
gesture-gameplay-ideas.md   手势玩法思路整理
AGENTS.md                   仓库协作规则
prompt.md                   用户提示词记录
```

## 开发说明

当前项目不依赖构建工具，核心代码为原生 HTML/CSS/JavaScript。修改后可用以下命令做基础语法检查：

```bash
node --check ./src/game.js
```

MediaPipe 通过 CDN 加载，离线环境下手势识别不可用，但鼠标/触控 fallback 仍可用于验证游戏逻辑。
