# PBFScape v0.89 測試報告

基礎：0.88.13.zip；完整網站程式，未部署 GitHub、不含實際城市與航照。

## 已驗證
- 全部 JS 經 Node 語法檢查；四個 HTML DOM ID 唯一、引用本站腳本存在。
- Node VM 隔離測試（模擬 DOM、Canvas、HTTP、IndexedDB、影像）：4 個城市區塊只選其中 3 個，75/100 航照區；首次 403 在第 26 次請求停止，25 區保留，續傳僅請求剩下 50 區；另一次 75 區無手動續傳，自動跨過 50 區且觸發 10 秒等待；重新選擇同任務恢復設定、再次確認授權後零重複影像請求；未確認前零影像請求。模擬縮短等待，非真實網路耗時。
- PMQueue：503 指數退避 2s/4s，Retry-After 120s 不自動連續重試、取消有效。ZIP 的 CRC 與 75 區 manifest 可由 Python 讀取；測試影像 blob 為替身，不宣稱真實 PNG 解碼/對位。
- SDSpatial：常駐區數、GPU 紋理預算估算、LOD 分級、遲滯與預測方向規則的隔離測試。GPU 實際載入、視覺接縫及效能仍未測。
- gzip 壓縮副檔工具：合成 GLB 標頭 payload 往返 byte 相同、原檔不變、manifest 記錄正確；未測真實 OSM2World 壓縮率或真實 GPU 解碼。
- Chromium set_content 靜態 HTML/CSS：1366×850 與 390×844，無水平溢位，進階收合，主要按鈕及進度可見。

## 限制與待驗證
- Chromium 實際 localhost 導航被管理員政策阻擋（ERR_BLOCKED_BY_ADMINISTRATOR），所以無真實瀏覽器 IndexedDB、完整駕駛、GPU FPS、File System Access 實測。無法提供實際效能增益數字。
- 真實 Praha/Helsinki/OAM 航照、授權、批次條款、CORS、500 區持久化寫入、跨裝置均未驗收。授權確認不替代來源許可。上版使用者已下載工作不更改 hash 規則，但未持有使用者瀏覽器資料，未能直接驗證其 150 區快取。
- 航照 LOD 在瀏覽器端降採樣並生成 mipmap，不是遠端多解析影像金字塔；初次每區仍下載原 PNG。解析度切換保留原始 blob，離開常駐範圍才釋放。實際 GPU 記憶體包含其他資源，估算僅航照紋理。
- 精細模型分級依現有 OSM 基礎模型與距離材質策略，未產生真正中距離簡化 GLB 網格或跨區統一物理場。Meshopt／Draco 尚未完成，gzip 為可選傳輸壓縮。外部圖資路徑沿用原支援，未搬遷。
- Rapier 未內建新套件，物理、碰撞公式未改動。未修改城市格式、原圖或既有工作快取規則。關閉網頁不背景下載，重新確認授權後續傳。
