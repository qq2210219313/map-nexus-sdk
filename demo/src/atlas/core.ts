import type { ParamDoc } from './types'

/** 构造一条参数文档。 */
export function param(
  name: string,
  type: string,
  description: string,
  required = false,
  defaultValue?: string,
): ParamDoc {
  return { name, type, description, required, ...(defaultValue === undefined ? {} : { defaultValue }) }
}

/**
 * 示例共用的中文标注助手。
 * 只负责解释当前示例展示的对象与参数，不再绘制背景底板或装饰几何。
 */
export const CAPTION_HELPER = `const caption = (id, text, dx, dy, color = '#d8f8ff', height = 120) =>
  map.entity.label({
    id,
    position: at(dx, dy, height),
    style: {
      text,
      font: '600 12px "Microsoft YaHei", sans-serif',
      fillColor: color,
      outlineColor: '#020712',
      outlineWidth: 4,
      style: 'fill_and_outline',
      showBackground: true,
      backgroundColor: '#04101fe6',
      backgroundPadding: { x: 7, y: 4 },
      disableDepthTestDistance: 50000000,
      distanceDisplayCondition: { near: 0, far: 30000 },
    },
  })`

const NEON_SHADER = [
  'uniform sampler2D colorTexture;',
  'uniform float amount;',
  'in vec2 v_textureCoordinates;',
  'void main() {',
  '  vec2 uv = v_textureCoordinates;',
  '  vec2 c = uv - 0.5;',
  '  float r = length(c);',
  '  vec2 split = c * r * 0.014 * amount;',
  '  vec4 color = vec4(',
  '    texture(colorTexture, uv + split).r,',
  '    texture(colorTexture, uv).g,',
  '    texture(colorTexture, uv - split).b,',
  '    1.0',
  '  );',
  '  float scanline = 0.955 + 0.045 * sin(uv.y * 900.0);',
  '  float vignette = 1.0 - smoothstep(0.30, 0.86, r);',
  '  color.rgb = color.rgb * scanline * (0.72 + 0.28 * vignette);',
  '  color.rgb += vec3(0.0, 0.018, 0.05) * vignette;',
  '  out_FragColor = color;',
  '}',
].join('\n')

/** 生成「先建对象、再更新 / 删除」类示例：仅注入中文标注助手与当前方法的示例主体。 */
export function withStage(body: string, cameraHeight = 5600, pitch = -52): string {
  return `${CAPTION_HELPER}\n\n${body}\n\nmap.camera.setView(targetView(ORIGIN.lng, ORIGIN.lat, ${cameraHeight}, ${pitch}))`
}

/**
 * 后处理示例专用：示例自身的 fragmentShader 就是要演示的 API 对象，
 * 因此保留 stage 的添加与清理，但同样不绘制背景底板。
 */
export function withNeonStage(body: string): string {
  const lines = [
    CAPTION_HELPER,
    '',
    'const SHADER = [',
    ...NEON_SHADER.split('\n').map((line) => `  ${JSON.stringify(line)},`),
    "].join('\\n')",
    '',
    'const stageId = map.postProcess.add({',
    '  fragmentShader: SHADER,',
    '  uniforms: { amount: 1.35 },',
    '  textureScale: 1.0,',
    "  sampleMode: 'linear',",
    '})',
    'onCleanup(() => { if (map.postProcess.get(stageId)) map.postProcess.remove(stageId) })',
    '',
    body,
    '',
    'map.camera.setView(targetView(ORIGIN.lng, ORIGIN.lat, 5600, -52))',
  ]
  return lines.join('\n')
}
