# 头像参数

## 外观

| 参数         | 可选值                                                                                                                                                                |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shape`      | `circle`、`pebble`、`squircle`、`capsule`、`triangle`、`hexagon`、`cloud`、`droplet`、`square`、`diamond`、`pentagon`、`ghost`、`jellyfish`、`octopus`                |
| `expression` | `neutral`、`attentive`、`surprised`、`excited`、`happy`、`laughing`、`angry`、`sad`、`scared`、`wary`、`confused`、`curious`、`proud`、`shy`、`unimpressed`、`sleepy` |
| `color`      | `ink`、`cream`、`brown`、`red`、`orange`、`amber`、`green`、`turquoise`、`blue`、`purple`、`pink`、`gray`，或形如 `#3b93f0` 的色值                                    |
| `character`  | 毛绒预设角色有 `nexo`、`vita`、`cloe`、`malu`、`yoshi`、`fred`                                                                                                        |
| `transition` | 毛绒换装支持 `flip`、`pop`、`warp`、`dissolve`、`cut`，默认 `flip`                                                                                                    |

可以通过主入口的 `SHAPES`、`EXPRESSIONS` 和 `COLORS` 读取所有外观选项。毛绒入口另有 `PLUSH_CHARACTERS`、`PLUSH_TRANSITIONS` 以及 `PLUSH_STATES`。

## 动作

| 适用头像   | `state`                                                                                   |
| ---------- | ----------------------------------------------------------------------------------------- |
| 两者都支持 | `idle`、`thinking`、`wink`、`wide`、`notify`                                              |
| 仅扁平     | `alert`、`exclaim`、`sleep`、`egg`、`hexagon`、`play`、`orbit`、`burst`、`comet`、`swirl` |
| 仅毛绒     | `asleep`、`failed`                                                                        |

扁平版默认序列 `defaultCycle().blocks` 有 14 段。额外的 `swirl` 是可以单独调用的旋涡动作。`sleep` 会让扁平头像缩成跳动的小点，`asleep` 会让毛绒头像闭上眼睛并浮出睡眠符号。

`BloubBot` 可以用 `ref` 取得 `BloubBotRef`。`seek(index, offset)` 跳到某一段，索引从零开始，偏移以秒为单位。`renderAt(seconds)` 按序列时间渲染。只需单个状态的静态图时，使用 `frozenAt={POSES[state]}`。

## 渲染细节

- `src/core` 根据秒数计算几何。64 个等角度采样点让不同轮廓可以逐点插值。身体半径为 100，SVG 画布从 −158 到 158，为轨道和彗星拖尾留出空间。
- 眼睛投影在球面上。引擎为每种形状、状态和表情预先计算眼睛偏移，避免边缘抖动。切换动作时会从当前画面继续过渡。
- `src/utils` 管理动画调度。同一帧率的头像共用刷新回调，每个头像保留独立时钟。离开视口时默认停止计时。
- `src/plush` 负责纹理、眼睛和换装。灰度身体按色值着色并缓存。只有 `warp` 过渡临时使用 WebGL 2，无法使用时直接切换图片。
- 浏览器打包工具需要处理 `new URL(..., import.meta.url)`。也可以将包里的 `dist/package/assets` 放到静态目录，设置 `assetBase="/avatars/"`。服务端默认输出占位 SVG，浏览器接管后再显示毛绒素材。提供公开的 `assetBase` 后，预设角色的身体可以随服务端页面一起输出。
