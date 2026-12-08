# PBFScape v0.926 測試報告

基準：使用者上一版完整 PBFScape_v0.92.5.1.zip，未改 GitHub 正式站。保留原有城市資料路徑、GA4、授權及模組化架構。

## 實際執行結果

- `node --test tests/core.test.cjs tests/rapier-wiring.test.cjs`：12/12 通過（9 項 Junction 資料測試，3 項 Rapier API 替身接線測試）。包含裁切、分層候選、車道方向、OSM via-node 禁止轉向、停止線／群組、人行道入口、圓環不自動啟用假想號誌、靜態柱體幾何、接觸步進與失敗回退。Rapier 替身不是 WASM 物理測試。
- 原 `tools/test_09.cjs`、`test_091.cjs`、`test_092.cjs`、`test_0921_preview.cjs`、`test_0923_camera.cjs`：5/5 通過；含六交通工具自訂物理、橋隧、分區高度保護、導航、PBF 解碼及相機。
- `tests/integration_test.py`：完整主頁原始 HTML/CSS/JS + 合成 OSM，Chromium 1366×768、390×844、768×1024、1024×768 四尺寸通過。建置、8 車道／4 車流入口／4 號誌群組、OSM 號誌、獨立人行道需求、數值與 +100、3D 拖曳、2D 重置、地圖點選、JSON 匯出、返回主頁恢復、抽屜記憶、候選選單 12px。手機及直向平板採模擬觸控 tap。測試中發現 touch pointerup 開啟抽屜後同次 click 被重新命中遮罩，修正為只有遮罩自身 pointerdown 才能關閉，四尺寸重測通過。
- `tests/browser_test.py`：獨立宿主 fixture，四尺寸通過。
- JS 語法、ZIP CRC、所有 TEST-REPORT 路徑檢查通過。

## 尚未驗收

- 開發環境無法解析 npm registry，原 ZIP 及已檢查的 GitHub 本機套件路徑不含 Rapier WASM；未驗證真實 0.19.3 WASM 初始化、碰撞反應、CCD 穿透、雙輪／行人碰撞、實際效能或手感。保留本機優先與 CDN 備援；載入失敗可重試且明示相容模式。替身接線通過不等於真實物理通過。
- Chromium 以內嵌本地模組、合成 OSM、替代 fetch 及記憶體 localStorage 驗證，不是 GitHub Pages 正式部署；真實 Praha／台南、外部 API、GLB、串流、Safari／實機手機及瀏覽器跨重載持久化仍需實測。
- 車道、轉向、停止線、群組及穿越道為草案；未驗證實地車道、號誌時相、衝突矩陣、行人連通性及淨空時間。流量是設定需求，不生成移動人車。JSCAD 與 AI 待後續版本。

## 部署

解壓合併原 games/PBFScape/，保留 cities、航照、自訂模型及已安裝 libs/rapier。ZIP 內所有 TEST-REPORT 都在 doc；舊站根目錄殘留檔不會因合併而自動刪除。
