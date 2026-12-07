# v0.92.1 測試報告

以 `PBFScape_v0.92.zip` 為基礎。使用者回報匯入 tainan.osm.pbf 後無如 praha.osm.gz 的預覽。未取得兩個原始圖資，無法判定現場唯一根因。

## 已確認問題與修正
- 原解碼器以欄位是否存在判斷 DenseNodes 是否含標籤，合法零長度 packed keys_vals 會誤判缺少終止符。依 OSM PBF 規格（https://wiki.openstreetmap.org/wiki/PBF_Format）改為檢查實際陣列內容。
- 增加 Worker 握手、10 秒啟動逾時與同解碼器主執行緒 fallback；不對格式或容量失敗重試。
- 原始向量預覽附近顯示匯入狀態、進度、錯誤、無可繪製幾何提示。保留原有 80 MB 與 60 萬物件上限、分區與授權。

## 已執行測試
- node tools/test_092.cjs：原測試及四種無標籤密集節點編碼、錯誤非空標籤陣列拒絕測試通過。
- node tools/test_0921_preview.cjs：模擬 DOM、Canvas 與 Worker 訊息，執行實際 editor.js、worker、decoder、SDOSM、SDTiles：空標籤 PBF 匯入、自動定位、畫布道路繪製呼叫、分區成功且 ZIP 可用、損壞檔案錯誤顯示及舊圖保留、Worker 啟動阻擋後相容模式、JSON 與 gzip JSON 回歸通過。非實機瀏覽器測試。
- HTML 版本與快取更新；全站 JS 語法、舊有物理及導航 mock 測試、ZIP 完整性檢查。

## 尚未驗證
Chromium 環境拒絕網站導覽（ERR_BLOCKED_BY_ADMINISTRATOR），未完成實際瀏覽器、XML gzip 瀏覽器解析、手機或真實 BBBike 資料驗收。若仍無預覽，需使用者提供原始 tainan.osm.pbf 及新狀態訊息；可能為容量、其他壓縮格式、來源幾何、部署或其他原因。
