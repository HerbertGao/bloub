# @meowsora/bloub-vue

Animated SVG avatars for Vue 3.5 and later in the Vue 3 series.

```sh
npm install @meowsora/bloub-vue
```

```vue
<script setup lang="ts">
import { BloubBot } from '@meowsora/bloub-vue'
import { PlushBot } from '@meowsora/bloub-vue/plush'
</script>

<template>
  <BloubBot shape="ghost" color="purple" :size="96" follow />
  <PlushBot character="nexo" state="thinking" :size="96" />
</template>
```

See the [avatar reference](https://github.com/meowsora/bloub/blob/main/docs/avatars.md) for playback controls, slots and server rendering.
Review the [plush license](https://github.com/meowsora/bloub/blob/main/LICENSE) before using textured avatars.
