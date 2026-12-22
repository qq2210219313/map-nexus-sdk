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

export const STAGE_FLOOR = `const stage = map.entity.rectangle({
  id: 'atlas-stage',
  style: {
    coordinates: { west: ORIGIN.lng - 0.026, south: ORIGIN.lat - 0.022, east: ORIGIN.lng + 0.026, north: ORIGIN.lat + 0.022 },
    height: 0,
    fill: true,
    fillColor: '#061321e6',
    outline: true,
    outlineColor: '#286487',
    outlineWidth: 1,
  },
})`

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

/** 默认相机：既能看到阵列，又保留斜视纵深。 */
export const SHOWCASE_CAMERA = `map.camera.setView(targetView(ORIGIN.lng, ORIGIN.lat, 5600, -52))`

export const NEON_SHADER = [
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

/** 生成「先建对象、再更新 / 删除」类示例共用的场景底板。 */
export function withStage(body: string, cameraHeight = 5600, pitch = -52): string {
  return `${STAGE_FLOOR}\n\n${CAPTION_HELPER}\n\n${body}\n\n${SHOWCASE_CAMERA.replace('5600', String(cameraHeight)).replace('-52', String(pitch))}`
}

export function withNeonStage(body: string): string {
  const lines = [
    STAGE_FLOOR,
    '',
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
    SHOWCASE_CAMERA,
  ]
  return lines.join('\n')
}
