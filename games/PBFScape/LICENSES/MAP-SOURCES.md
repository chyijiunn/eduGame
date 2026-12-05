# 圖資來源與規格（v0.84.2）

- OSM 資料：© OpenStreetMap contributors，ODbL 1.0，https://www.openstreetmap.org/copyright 、https://opendatacommons.org/licenses/odbl/1-0/ 。公開散布原始或衍生資料庫須依 ODbL 履行標示及適用的共享義務；高程資料另依其授權。
- Geofabrik 官方區域索引： https://download.geofabrik.de/technical.html 、https://download.geofabrik.de/index-v1.json 。PBF 由使用者自行下載及本機處理，索引只作區域選擇。不得將資料授權視為網路服務無限使用許可。
- PMTiles v3 格式規格：https://github.com/protomaps/PMTiles/tree/main/spec/v3 ；MVT 格式：https://github.com/mapbox/vector-tile-spec ；Protomaps 圖層：https://docs.protomaps.com/basemaps/layers 、下載說明：https://docs.protomaps.com/basemaps/downloads 。本版有限解碼器為專案自行實作，未內附第三方 PMTiles 檔案或 SDK。使用者須確認輸入圖資為具有相應使用、轉換及散布權利的 OSM 資料，額外授權與署名應一併保存；來源 metadata attribution 會保留於 manifest.provenance 及 LICENSE.txt。遠端網址必須允許該用途與 HTTP Range/CORS。未設定任何公共 PMTiles 服務為預設背景端點。
- 公共 Overpass 使用規範：https://dev.overpass-api.de/overpass-doc/en/preface/commons.html 。不批次自動下載；遵守服務限制。
- 所附合成測試圖資並非真實城市，不代表任何供應商的實際覆蓋、精細度、速度或穩定性。
