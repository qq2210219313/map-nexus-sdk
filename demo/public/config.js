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
   *             （默认使用随 SDK 分发的离线 NaturalEarthII 世界底图）
   *   - 'url'：XYZ / URL 模板，例如 '/tiles/{z}/{x}/{y}.png'
   * url: 服务目录或模板地址
   * fileExtension: 仅 tms 使用，瓦片扩展名（默认 png；NaturalEarthII 为 jpg）
   * credit: 版权署名文本
   * minimumLevel / maximumLevel: 可选的瓦片层级范围
   * subdomains: 仅 url 使用，可选的子域列表，模板中用 {s} 引用
   */
  tile: {
    type: 'tms',
    url: '/cesium-static/Assets/Textures/NaturalEarthII',
    fileExtension: 'jpg',
    credit: 'Natural Earth II — public domain',
    minimumLevel: 0,
    maximumLevel: 2,
  },

  /**
   * 默认高程（地形）。所有由本 Demo 创建 / 重建的地图都会读取这里。
   *
   * type:
   *   - 'ellipsoid'：不加载外部高程，使用 WGS84 椭球（默认，离线可用）
   *   - 'url'：Cesium Terrain，需在 url 填地形服务地址
   *   - 'arcgis'：ArcGIS 高程服务，在 url 填 ImageServer 地址，可选 token
   *   - 'ion'：Cesium Ion 地形，需 assetId，可选 accessToken
   *
   * 示例（改用在线高程时把 type / url 换成下面的值）：
   *   type: 'arcgis',
   *   url: 'https://elevation3d.arcgis.com/arcgis/rest/services/WorldElevation3D/Terrain3D/ImageServer'
   *
   * requestVertexNormals / requestWaterMask：url / ion 地形是否请求法线、水面掩膜
   */
  elevation: {
    type: 'ellipsoid',
    url: '',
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
