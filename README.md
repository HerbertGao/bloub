# @meowsora/bloub

独立的 React 19 动态头像组件库。`BloubBot` 绘制扁平 SVG 头像，`PlushBot` 使用带有毛绒纹理的图片。两者共用动画引擎，分别提供导入入口。

## 本地预览

使用 Node.js 24 或更新版本和 pnpm 12.29.0。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

打开 [本地预览页](http://localhost:5190/)。左右两边可以对比同一款头像。点击底部动作可以切换状态，再次点击可以重播。两种头像独有的动作只在对应的一侧播放，另一侧回到待机。

- 点击颜色旁的十六进制色值可以自选颜色。
- 在毛绒头像右上角选择预设角色。选择「同款外观」恢复与扁平头像同步。
- 「定格」会显示当前动作的代表画面。开启系统的减少动态效果选项时，页面默认定格。
- 切换毛绒过渡方式后，更换形状、颜色或角色即可看到效果。

## 在 React 中使用

这是一个私有包。先在此仓库运行 `pnpm run build:package` 和 `pnpm pack`，然后在使用方项目中运行 `pnpm add /path/to/meowsora-bloub-0.7.0.tgz`，将路径替换为实际生成的压缩包。使用方需要安装 React 和 React DOM 19。

```tsx
import { BloubBot } from '@meowsora/bloub'
import { PlushBot } from '@meowsora/bloub/plush'

export function Avatars() {
  return (
    <>
      <BloubBot shape="ghost" expression="curious" color="purple" size={96} state="idle" />
      <PlushBot shape="octopus" expression="happy" color="#3b93f0" size={96} state="thinking" />
    </>
  )
}
```

外观标识符和素材文件名统一使用英文。组件只接受英文标识符。React 样式通过 `className` 和 `style` 对象传入。

| 属性                                  | 用法                                                             |
| ------------------------------------- | ---------------------------------------------------------------- |
| `shape`、`expression`、`color`        | 设置形状、基础表情和颜色。颜色也支持 `#rrggbb`                   |
| `size`                                | SVG 宽高，单位为像素                                             |
| `state`                               | 控制当前动作。某些动作有自己的形状或表情                         |
| `fps`、`autoPause`                    | 限制刷新频率，默认在屏幕外和后台暂停                             |
| `paused`、`frozenAt`                  | 前者等待过渡完成后暂停，后者按秒选定画面                         |
| `follow`、`initialPhase`              | 跟随指针，或为多个头像设置不同的起始时间。跟随指针时仍会更新画面 |
| `character`、`eyeScale`、`transition` | 毛绒版专用。预设角色自带造型和颜色，可以调整眼睛比例和换装过渡   |

扁平版保留了用代码编排动作的能力。下面的头像依次播放待机、思考、眨眼，然后循环。

```tsx
import { BloubBot, makeBlock } from '@meowsora/bloub'

const cycle = [makeBlock('idle'), makeBlock('thinking'), makeBlock('wink')]

export function Loop() {
  return <BloubBot size={96} cycle={cycle} playing />
}
```

完整选项见[头像参数](docs/avatars.md)。仓库保留本地预览和运行时组件，已经移除网页时间轴、图片和视频导出以及网站部署流程。

## 开发

| 命令                  | 用途                                                   |
| --------------------- | ------------------------------------------------------ |
| `pnpm test`           | 检查几何、动画、React 生命周期和毛绒渲染               |
| `pnpm build`          | 类型检查，构建预览页、浏览器和服务端组件，以及类型声明 |
| `pnpm run pack:check` | 构建组件库，用独立 React 项目安装本地压缩包并验证      |
| `pnpm run verify`     | 执行格式、代码、测试、构建和打包检查                   |
| `pnpm assets`         | 在增删毛绒素材后重新生成图片清单                       |

## 来源与许可

动画数据、原始实现和毛绒素材来自 Jérémy Perret 的 [Bloub v0.7.0](https://github.com/NorbertBodziony/bloub/tree/4194610ee60664a7497c1055d2215e8f0f65b92f)。本仓库保留[原始 MIT 许可和版权声明](LICENSE)。
