# Photomap Editor v0.88.10

## 最短流程（建議第一次使用）

1. 駕駛頁設定最上方第三顆 **Photomap** 開啟獨立頁面。
2. 選擇網站已建立的分區城市，或選「城市 JSON／ZIP」匯入 Map Editor 的城市 ZIP、城市 JSON 或 manifest.json；也可選完整城市資料夾。若只匯入 manifest，僅有範圍網格，沒有道路建物可比對。完整城市 ZIP/JSON/資料夾可讀取實際向量（以中心最多 24 區為限）。
3. GeoTIFF → 選擇影像。請使用具有效地理座標及明確授權的 8-bit RGB/RGBA 正射影像。QGIS 內匯出 GeoTIFF，建議 EPSG:4326、北向、無壓縮；WGS84 UTM（Praha 可用 EPSG:32633）亦支援。只支援未旋轉且具有 ModelPixelScale / ModelTiepoint 與可辨識 EPSG GeoKeys 的 TIFF。其他 CRS、BigTIFF、LZW、JPEG 壓縮、內部遮罩、影像金字塔等，請用 QGIS 重新輸出或 Mac 工具。
4. 在左側預覽確認實際地物與向量是否重合；拖曳平移，滑鼠滾輪縮放，重設視角可回到原範圍。道路黃色、建築青色，疊合與分區網格可個別切換。覆蓋率為有限解析度預覽估算，不代表測量精度，需人工核對。
5. 選 64/128/256/512 px。每原城市區塊切成 5×5 航照區；500m 原區塊對應 100m 航照區，512px 約 19.5cm/輸出像素。輸出間距不是原始影像解析度。
6. 填寫真實來源、完整署名、授權名稱與條款網址、拍攝日期（可留空）。確認授權允許取得、重投影、加工、保存；公開使用另需具備散布權。按對位檢查並勾選已核對；輸出 `<cityId>_photomap.zip`。
7. 解壓得到 `photomap/photomap.json`、PNG 與 `LICENSE.txt`，整個資料夾放到 `cities/<cityId>/photomap/`，或駕駛頁「畫面與效能 → Photomap 航照 → 選擇航照」選取該資料夾。地表材質切換航照／混合；WebGL 2 不可用時維持程序化材質。城市 ID、版本、原點、網格尺寸必須與原城市一致。

## 網路服務（選用）

先選城市、填寫來源署名與授權、確認允許對應服務使用方式；只有主動按取得影像才送出影像請求。

- WCS：貼上供應商／QGIS 已組好的完整 GetCoverage HTTPS URL，回傳格式必須是本頁支援的 GeoTIFF。暫不自動查詢 GetCapabilities 或推測 coverage ID。
- WMS：輸入 HTTPS 服務網址、圖層名稱與最大邊長，使用 WMS 1.1.1 GetMap、SRS=EPSG:4326、PNG 透明影像與城市 bbox。影像尺寸不符要求則拒絕。
- WMTS：僅支援與標準 Web Mercator XYZ 兼容、左上原點的 `{z}/{x}/{y}` HTTPS 模板。選 0–20 層級，最多 64 張，256px 或 512px 同尺寸。任意 WMTS TileMatrixSet、非 XYZ 行列方向、需要登入的服務尚不支援。
- 網頁不使用轉送代理，不繞過 CORS。供應商可能拒絕跨來源讀取、裁切、保存或公開散布。可改用 QGIS 或合法原始下載，不可擅自截取受限制的地圖服務。
- 保存來源只保存網址與來源／署名／授權參數至瀏覽器 LocalStorage，不保存影像。不要保存含 token、key、簽名、帳密或私人參數的 URL。移除來源可清除個別記錄。

## 瀏覽器預算及限制

64 MiB 檔案上限、16,777,216 原始像素、128 有效輸出區、33,554,432 輸出像素、128 MiB PNG 資料上限。圖片處理在瀏覽器記憶體內執行；接近上限時低階設備仍可能不足。取消可中止網路與分區流程；同步解碼或單一區塊取樣須等當前步驟完成。UTM 使用 WGS84 常見帶狀投影近似公式；跨換日線或極區不支援，其他投影請使用 GDAL/Rasterio。預覽沒有完整攝影測量或自動幾何配準能力。

大型影像／特殊 CRS：使用 `tools/import_photomap_mac.command` 或 `tools/import_photomap.py`；詳見 `PHOTOMAP-GUIDE.md`。原圖資和 GLB 不須重新製作。

## 來源入口

- 捷克 ČÚZK：https://ags.cuzk.gov.cz/opendata/
- 臺灣國土測繪中心：https://maps.nlsc.gov.tw/
- USGS：https://earthexplorer.usgs.gov/
- OpenAerialMap：https://openaerialmap.org/

入口不等於授權、API 端點或實測可下載的服務。各資料集須另外確認授權和格式。本版不提供預設全球影像供應商或商業 API 金鑰。
