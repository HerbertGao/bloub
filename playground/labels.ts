import type { ColorId, ExpressionId, ShapeId, StateId } from '../src'
import type { PlushState, PlushTransition } from '../src/plush'

export const shapeLabels: Record<ShapeId, string> = {
  circle: '圆形',
  pebble: '卵石',
  squircle: '圆角方形',
  capsule: '胶囊',
  triangle: '三角形',
  hexagon: '六边形',
  cloud: '云朵',
  droplet: '水滴',
  square: '方形',
  diamond: '菱形',
  pentagon: '五边形',
  ghost: '幽灵',
  jellyfish: '水母',
  octopus: '章鱼',
}

export const expressions: Record<ExpressionId, string> = {
  neutral: '平静',
  attentive: '专注',
  surprised: '惊讶',
  excited: '兴奋',
  happy: '开心',
  laughing: '大笑',
  angry: '生气',
  sad: '难过',
  scared: '害怕',
  wary: '怀疑',
  confused: '困惑',
  curious: '好奇',
  proud: '得意',
  shy: '羞怯',
  unimpressed: '无趣',
  sleepy: '困倦',
}

export const colors: Record<ColorId, string> = {
  ink: '墨黑',
  brown: '棕色',
  red: '红色',
  orange: '橙色',
  amber: '琥珀色',
  green: '绿色',
  turquoise: '青绿色',
  blue: '蓝色',
  purple: '紫色',
  pink: '粉色',
  gray: '灰色',
  cream: '奶油白',
}

export const states: Record<StateId | PlushState, string> = {
  idle: '待机',
  thinking: '思考',
  wink: '眨眼',
  wide: '睁大眼睛',
  notify: '通知',
  alert: '警示',
  exclaim: '感叹号',
  sleep: '休眠',
  egg: '蛋形',
  hexagon: '六边形',
  play: '播放',
  orbit: '轨道',
  burst: '爆散',
  comet: '彗星',
  swirl: '旋涡',
  asleep: '熟睡',
  failed: '失败',
}

export const transitions: Record<PlushTransition, string> = {
  flip: '翻转',
  pop: '弹出',
  warp: '变形',
  dissolve: '淡入淡出',
  cut: '直接切换',
}
