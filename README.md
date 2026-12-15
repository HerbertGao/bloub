# @meowsora/bloub

React 19 动态头像组件库。`BloubBot` 绘制扁平 SVG 头像，`PlushBot` 使用 WebP 纹理绘制毛绒头像。两个入口支持浏览器和服务端渲染，随包提供 TypeScript 类型声明。

## 安装

Web 项目请使用 React 19 和 React DOM 19。包发布到 npm 后，在项目目录运行以下命令即可安装。

```sh
npm install @meowsora/bloub
```

使用 pnpm 时运行 `pnpm add @meowsora/bloub`。本地试用可以先在源码仓库运行 `pnpm build` 和 `npm pack`，再到使用方项目运行 `pnpm add /实际路径/meowsora-bloub-0.1.0.tgz`。

## 快速开始

```tsx
import { BloubBot } from '@meowsora/bloub'
import { PlushBot } from '@meowsora/bloub/plush'

function Avatars() {
  return (
    <>
      <BloubBot shape="ghost" expression="curious" color="purple" size={96} state="idle" />
      <PlushBot shape="octopus" expression="happy" color="#3b93f0" size={96} state="thinking" />
    </>
  )
}

export { Avatars }
```

如果只需要扁平头像，从 `@meowsora/bloub` 导入即可。npm 安装包包含全部图片，但只使用扁平入口时，Vite 不会把毛绒素材打进应用。

## 常用属性

| 属性                                  | 用法                                                        |
| ------------------------------------- | ----------------------------------------------------------- |
| `shape`、`expression`、`color`        | 选择形状、表情和颜色。颜色也支持 `#rrggbb`                  |
| `size`                                | 设置 SVG 的宽和高，单位为像素                               |
| `state`                               | 指定动作，如 `idle`、`thinking`、`wink`、`wide` 或 `notify` |
| `fps`、`autoPause`                    | 限制刷新频率，默认在视口外或页面隐藏时暂停                  |
| `paused`、`frozenAt`                  | 等过渡完成后暂停，或按秒定格在指定画面                      |
| `follow`、`initialPhase`              | 跟随指针，或为多个头像设置不同的起始时间                    |
| `className`、`style`、`ariaLabel`     | 设置样式和无障碍名称                                        |
| `character`、`eyeScale`、`transition` | 毛绒版专用。选择预设角色、眼睛比例和换装过渡                |
| `assetBase`                           | 毛绒版专用。指定以 `/` 结尾的公开图片目录                   |

主入口导出 `SHAPES`、`EXPRESSIONS`、`COLORS` 和 `STATES`。毛绒入口导出 `PLUSH_SHAPES`、`PLUSH_CHARACTERS`、`PLUSH_STATES` 和 `PLUSH_TRANSITIONS`。完整参数表和渲染细节见源码仓库的 `docs/avatars.md`。

### 扁平头像的动作序列

下面的头像会依次播放待机、思考和眨眼，然后循环。

```tsx
import { BloubBot, makeBlock } from '@meowsora/bloub'

const cycle = [makeBlock('idle'), makeBlock('thinking'), makeBlock('wink')]

function Loop() {
  return <BloubBot size={96} cycle={cycle} playing />
}

export { Loop }
```

### 毛绒素材和服务端渲染

使用 Vite 等支持 `new URL(..., import.meta.url)` 的打包工具时，应用构建会处理毛绒图片。服务端默认输出占位 SVG，浏览器接管后显示图片。

如需在服务端输出预设角色的身体图片，可以把包内 `dist/package/assets/` 的内容复制到网站的公开目录，例如 `/avatars/`，并指定 `assetBase`。

```tsx
<PlushBot character="nexo" assetBase="/avatars/" size={96} />
```

## 本地开发

使用 Node.js 24 或 26，以及 `package.json` 中指定的 pnpm 版本。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

打开[本地预览页](http://localhost:5190/)即可并排比较两种头像。点击动作可以切换或重播，点击颜色值可以自选颜色。毛绒头像支持预设角色和换装过渡。选择「定格」可以查看动作的代表画面。

| 命令                    | 用途                                                                        |
| ----------------------- | --------------------------------------------------------------------------- |
| `pnpm check`            | 检查 TypeScript 类型                                                        |
| `pnpm test`             | 运行单元测试                                                                |
| `pnpm build`            | 将两个 ESM 入口、类型声明和图片构建到 `dist/package/`                       |
| `pnpm build:playground` | 构建并检查预览页，可用 `pnpm preview` 查看                                  |
| `pnpm test:package`     | 构建组件库，在独立 React 项目中安装压缩包并检查类型、服务端渲染和浏览器构建 |
| `pnpm verify`           | 执行格式、代码、类型、单元测试、预览页和安装包检查                          |
| `pnpm assets`           | 素材变动后重新生成 WebP 清单                                                |

## 来源与许可

`@meowsora/bloub` 是独立维护的 React 版本。动画数据、原始实现和毛绒素材来自 Jérémy Perret 的 [Bloub v0.7.0](https://github.com/NorbertBodziony/bloub/tree/4194610ee60664a7497c1055d2215e8f0f65b92f)。发行包保留原始 MIT 许可和版权声明，详见 `LICENSE`。
