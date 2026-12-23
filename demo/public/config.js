/**
 * Demo 默认地图数据源配置。
 *
 * 这里集中管理 Demo 的默认地图地址：底图瓦片、高程（地形）、影像示例瓦片、
 * 3D Tiles、模型和天空盒。修改后刷新页面即可生效；业务工程可以把同样的配置
 * 传给 createMap / map.imagery / map.terrain。
 *
 * 该文件原样复制到构建产物的 /config.js，由 index.html 在 Demo 模块之前加载。
 */
window.DEMO_CONFIG = {
  /**
   * 默认底图瓦片。所有由本 Demo 创建 / 重建的地图都会使用这里的配置。
   *
   * type:
   *   - 'tms'：TileMapService，url 指向包含 tilemapresource.xml 的目录
   *             （随 SDK 分发的离线 NaturalEarthII 世界底图即此类型）
   *   - 'url'：XYZ / URL 模板，例如 '/tiles/{z}/{x}/{y}.png'
   * url: 服务目录或模板地址
   * fileExtension: 仅 tms 使用，瓦片扩展名（默认 png；NaturalEarthII 为 jpg）
   * credit: 版权署名文本
   * minimumLevel / maximumLevel: 可选的瓦片层级范围
   * subdomains: 仅 url 使用，可选的子域列表，模板中用 {s} 引用
   */
  tile: {
    // 当前底图：谷歌全球卫星影像（无偏移 XYZ 瓦片，全球覆盖，无需密钥）。
    // {s} 由 subdomains 中的 mt0–mt3 轮流替换，{z}/{x}/{y} 由 Cesium 按 Web 墨卡托瓦片编号填充。
    // 谷歌瓦片服务允许跨域访问，因此浏览器可以直接加载；国内网络需要能访问 google.com。
    // 想看谷歌地形底图可把 lyrs=s 换成 lyrs=p（带注记）或 lyrs=t（无注记），但它只是图片。
    type: 'url',
    url: 'https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    credit: 'Google',
    // 谷歌卫星影像全球范围可用层级为 0–20，超出范围不再发请求。
    minimumLevel: 0,
    maximumLevel: 20,
  },

  /**
   * 默认高程（地形）。所有由本 Demo 创建 / 重建的地图都会读取这里。
   *
   * type:
   *   - 'ellipsoid'：不加载外部高程，使用 WGS84 椭球（离线可用）
   *   - 'url'：Cesium Terrain，需在 url 填地形服务地址
   *   - 'arcgis'：ArcGIS 高程服务，在 url 填 ImageServer 地址，可选 token
   *   - 'ion'：Cesium Ion 地形，需 assetId，可选 accessToken
   *
   * 谷歌没有公开的全球高程瓦片（DEM）服务：lyrs=t 只是带等高线的地形晕渲图片，
   * 不含可参与几何计算的高程值，不能作为地形 Provider。因此全球真实高程仍使用
   * 无需密钥的 ArcGIS WorldElevation3D 全球服务；如需换成自建/其他 Cesium Terrain
   * 服务，把 type 改为 'url' 并填写对应地址即可。
   *
   * requestVertexNormals / requestWaterMask：url / ion 地形是否请求法线、水面掩膜
   */
  elevation: {
    type: 'arcgis',
    url: 'https://elevation3d.arcgis.com/arcgis/rest/services/WorldElevation3D/Terrain3D/ImageServer',
    requestVertexNormals: false,
    requestWaterMask: false,
  },

  /**
   * 影像示例使用的两套本地瓦片（map.imagery.* 示例的默认地址）。
   * 字段与 SDK ImageryAddOptions 一致，可直接交给 map.imagery.add(options)。
   */
  sampleTiles: {
    primary: {
      type: 'url',
      template: '/imagery/a/{z}/{x}/{y}.png',
      minimumLevel: 12,
      maximumLevel: 12,
      rectangle: { west: -0.084, south: -0.084, east: 0.084, north: 0.084 },
      visible: true,
    },
    alternate: {
      type: 'url',
      template: '/imagery/b/{z}/{x}/{y}.png',
      minimumLevel: 12,
      maximumLevel: 12,
      rectangle: { west: -0.084, south: -0.084, east: 0.084, north: 0.084 },
      visible: true,
    },
  },

  /** 3D Tiles 示例的默认 tileset.json 地址 */
  tilesetUrl: '/sample-tileset/tileset.json',

  /** 模型示例的默认 glTF 地址 */
  modelUrl: '/models/signal-beacon.gltf',

  /** 天空盒示例的默认贴图前缀（后面拼 px.jpg / mx.jpg 等六个方向） */
  skyboxBaseUrl: '/cesium-static/Assets/Textures/SkyBox/tycho2t3_80_',
};
