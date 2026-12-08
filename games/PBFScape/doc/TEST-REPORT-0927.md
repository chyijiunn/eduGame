# 0.927 測試紀錄

日期：2026-12-08；以 v0.926 ZIP 為底。

- Node 22 `node --test tests/models.test.cjs tests/core.test.cjs tests/rapier-wiring.test.cjs`：16/16（新增 4：12 模型幾何/OBB 包絡、非等比縮放和快取、旋轉/高差碰撞查詢、manifest）。JSCAD API 為測試替身，Rapier 接線亦為替身；不等同真實函式庫測試。
- `tools/test_09.cjs`, `test_091.cjs`, `test_092.cjs`, `test_0921_preview.cjs`, `test_0923_camera.cjs`：五組離線回歸通過。
- Chromium 完整宿主程式 + 合成 OSM，1366×768、390×844、768×1024、1024×768 均通過既有 UI、路口建置、流量、JSON 與回駕駛測試。
- `PBF_TEST_MODEL_API=1 python tests/integration_test.py` 同四尺寸通過模型預覽、輪椅模型切換、寬倍率、碰撞顯示、十二種網格匯出、保留路口。此路徑由測試攔截本機 JSCAD URL 回傳替身，並非正式套件。正式產品不使用替身。
- 0.928 UI 原型 Chromium 1366×768 / 390×844：三模式、週末觀光、13:30、數值 1777、視覺關閉/恢復、無橫向溢出通過。檔案 URL 被環境封鎖，使用 set_content 驗證。
- 限制：npm EAI_AGAIN，無法下載 JSCAD 2.12.1 或 Rapier WASM。未測真實 JSCAD 產生網格、真實城市、Safari 實機、CDN 可用性、物理動態碰撞或交通模型。0.928 原型僅設計提案。未部署 GitHub。
