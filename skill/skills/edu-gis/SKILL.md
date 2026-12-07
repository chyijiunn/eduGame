---
name: edu-gis
description: "處理真實地圖、OSM XML/PBF、Overpass JSON、MVT、DEM、航照 GeoTIFF、GPS、分區載入、3D 城市與導航的教育模擬。"
---
# edu-gis
適用於 PBFScape 類真實地理場景；其他模擬按需引用。以下是開發與驗收規範，不表示既有專案已實作或通過測試。

## 1. 資料入口與中間格式
- 明確區分 OSM XML（.osm）、gzip 壓縮 XML（.osm.gz）、OSM PBF（.osm.pbf/.pbf）、Overpass JSON、MVT（向量圖磚）、GeoJSON、DEM 與影像。副檔名與 MIME 只能輔助選擇；檢查實際內容及結構。改名不會轉換格式。
- 先檢查 file input accept、解壓路徑及實際解析器三者。若無 PBF 解碼器，提供清楚的拒絕訊息及 XML/JSON 轉換方式；不可單靠放寬 accept 宣稱支援 PBF。PBF 的 protobuf 容器及壓縮區塊須用相容解析器；MVT 也是 protobuf，但 schema 不同，不可互用。
- 解析需設大小、解壓後大小與時間上限；大檔可採 worker、分塊或離線預處理。處理取消、錯誤、缺失 node/way/relation、重複 ID、multipolygon 洞及不完整資料。ID 不可因數值精度而互撞；必要時用字串。
- 將原始格式正規化為版本化的場景資料（如 JSON），明列座標系、原點、單位、bbox、來源、資料日期及屬性。JSON 便於瀏覽器消費與除錯，但未必比 PBF 小；可選二進位或分塊格式，先量測，不強制換格式。
- Protomaps/PMTiles 是圖磚生態與封裝選項，與 OSM 原始資料的完整拓撲不同；只有確定圖層 schema、標籤及幾何資訊足夠才作替代。PBFScape 暫不強制採 MVT。

## 2. 座標與地形
- WGS84 緯經度輸入清楚標示；GeoJSON、OSRM 通常 longitude,latitude，UI 可顯示 latitude,longitude，轉換在單一入口。檢查有效範圍、有限數值及 bbox min/max；跨日期變更線需特別分割。投影、軸向、單位與原點寫入 metadata，不把度數當公尺。
- 小範圍場景用有明確原點的局部公尺座標；跨區域應選適當投影並驗證誤差。原點切換時視覺、車輛、碰撞及路線同步。
- OSM PBF 不自帶完整 DEM；個別 ele/highway/building 標籤也不是完整高度場。DEM 解碼、垂直基準、NoData、插值與邊緣需分別驗證。缺高度時標示估算，不假裝實測；建築 height/levels 缺失時用可追溯假設。
- 道路、橋梁、地下道、水體、建築、地形分層；保留 layer/bridge/tunnel 等相關標籤與優先順序，避免直接把所有幾何投影到地表。

## 3. 航照與靜態資源
- 區別靜態城市包、動態地圖擴展、精細 GLB 模型、航照貼圖與碰撞資料；不可用影像自動推導可信碰撞。圖層相互獨立，關閉航照不應改變物理結果。
- WCS/GeoTIFF 檢查 CRS、軸序、bbox、解析度、仿射轉換（旋轉/剪切）、NoData、Classic TIFF/BigTIFF 支援及服務例外 XML；不能把 XML 錯誤頁當影像。若讀取器不支援，指示離線轉換如 QGIS 重投影至支援的 north-up 格式，而非只改檔名。
- 先小範圍驗證定位及接縫，再分批下載；限制像素、併發、GPU 紋理與總記憶體。快取以資料源、版本、CRS、範圍、解析度為鍵。資料過期或不完整需提示；換城市取消舊請求，拒絕過期回應。
- 資料來源、署名、授權條款連結、取得日期及允許用途寫入 manifest；必要時補充投影、解析度、原始檔版本與再散布限制。

## 4. 外部服務與 GPS
- Overpass/OSRM/WCS 等服務需區別網路失敗、429、502/503/504、逾時、解析錯誤與無資料。有限重試、退避、尊重 Retry-After、快取及取消；不可並行轟炸服務或默默切換未核准供應商。公開端點不等於 SLA 或無限使用。
- GPS 在使用者點選後取得，處理 HTTPS/安全環境、拒絕、超時、低精度及手動緯經度替代。未授權不追蹤；不把精確位置寫入 GA4、公開資料包或預設永久存檔。送往外部路由/地理編碼服務前揭露用途與傳送範圍。
- 導航起點、終點、實際路網與座標順序需一致；無路線與網路錯誤分開顯示。先驗證回傳 geometry 與場景對齊，再顯示路線。教育模擬不保證真實道路可通行或即時安全。

## 5. 交付
讀取 edu-physics、edu-ui-design、edu-performance、edu-debug、edu-deployment 的 GIS 補充規範。按 tests/GIS-CHECKLIST.md 選擇適用項；每次記錄實測資料包、裝置、版本、實測結果與未測。授權核對參考 knowledge/gis-sources.md。
