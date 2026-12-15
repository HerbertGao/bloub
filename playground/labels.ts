import type { ColorId, ExpressionId, ShapeId, StateId } from '../src'
import type { PlushState, PlushTransition } from '../src/plush'

export const shapeLabels: Record<ShapeId, string> = {
  cercle: '圆形',
  galet: '卵石',
  squircle: '圆角方形',
  capsule: '胶囊',
  triangle: '三角形',
  hexagone: '六边形',
  nuage: '云朵',
  goutte: '水滴',
  carre: '方形',
  losange: '菱形',
  pentagone: '五边形',
  fantome: '幽灵',
  meduse: '水母',
  poulpe: '章鱼',
}

export const expressions: Record<ExpressionId, string> = {
  neutre: '平静',
  attentif: '专注',
  surpris: '惊讶',
  excite: '兴奋',
  heureux: '开心',
  hilare: '大笑',
  colere: '生气',
  triste: '难过',
  effraye: '害怕',
  mefiant: '怀疑',
  confus: '困惑',
  curieux: '好奇',
  fier: '得意',
  timide: '羞怯',
  blase: '无趣',
  somnolent: '困倦',
}

export const colors: Record<ColorId, string> = {
  encre: '墨黑',
  brun: '棕色',
  rouge: '红色',
  orange: '橙色',
  ambre: '琥珀色',
  vert: '绿色',
  turquoise: '青绿色',
  bleu: '蓝色',
  violet: '紫色',
  rose: '粉色',
  gris: '灰色',
  creme: '奶油白',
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
