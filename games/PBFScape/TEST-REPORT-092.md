# v0.92 測試報告

基礎：使用者提供 `0.91(1).zip`。新增 `tools/osm-pbf.js`、`tools/osm-pbf-worker.js`、`tools/test_092.cjs`，修改 `tools/editor.js`、`map_editor.html`、版本與快取參數、README 與 PBF-GUIDE。既有渲染、物理、導航與分區核心未改動。

## 已通過
- `node tools/test_092.cjs`：合成 raw header、zlib data、普通／密集節點、超過 32-bit 的 ID、正負差值、UTF-8 標籤、way 引用、relation role、HeaderBBox、進度、非預設 granularity、負 offset、raw data。接入原始 `SDTiles.pack`：1 道路分段、1 建築、1 設施、0 缺幾何；拒絕截斷、非 PBF、未知必要功能、錯誤 raw_size、缺資料。
- `node tools/test_091.cjs`：既有導航 mock 測試通過。
- `node tools/test_09.cjs`：既有物理、橋隧、碰撞、工作區測試通過。
- 全站 JavaScript 語法與 ZIP 完整性檢查。

## 未完成或限制
- 真實 BBBike PBF 未提供，尚未測試真實資料及大檔案壓力；合成資料不是實地測試。Chrome 啟動但環境拒絕 localhost `ERR_BLOCKED_BY_ADMINISTRATOR`，未完成網頁上傳、取消、Worker 實機、XML/JSON/GZ 瀏覽器回歸、城市 ZIP 下載或手機測試。原有文字格式解析方式保留，取消及忙碌狀態共用。
- 80 MB 上限對 PBF 採解壓區塊與 JSON 估算雙重限制，不是 XML 文字大小或實際 RAM 上限；大型 PBF 仍請使用既有 Mac 離線工具。預覽、結構化複製及分區仍可能消耗額外記憶體、短暫阻塞。格式僅標準 OSM snapshot raw/zlib；不支援歷史 PBF、其他壓縮、MVT。不補造缺失節點或跨界成員；資料完整度由原始擷取決定。
- 未部署 GitHub Pages；無城市圖資或 API key 隨包。保留原授權流程。
