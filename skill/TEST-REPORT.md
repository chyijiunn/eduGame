# v0.5.1 整合調整
本版只修改資料夾、入口文件、結構檢查路徑及選用 CI 範本。原始核心、範例及核心測試保持不變。從模擬 eduGame 根目錄執行結構驗證、8 項核心單元測試及重新建置全部通過；重新建置的 HTML 與 v0.5.0 位元組一致。本次未重跑瀏覽器測試，未實際接入 eduGame 或執行 GitHub Actions。

# v0.5.0 測試報告（2026-12-03）
## 實際執行
- `python tools/build.py`：通過，生成單檔 HTML。
- `python tools/validate.py`：通過，七個 Skill metadata、必要檔案、生成檔一致性、ID 與外部資源基本檢查。
- `node --test tests/core.test.cjs`：8/8 通過（Seed、時鐘、停止／重置、27 種步長與參數組合、500 個 Seed 的目標可達性、儲存、事件、CSV）。
- Chromium headless DOM 測試：1366×768、390×844、768×1024 三種視窗均通過。驗證研究模式預測、重跑、挑戰、暫停、重置、CSV 下載、清除、無 console error、無橫向溢出。DOM_ONLY=1 使用模擬 storage，不包含真正跨重載保存。

## 限制與未測
本次容器瀏覽器政策封鎖 file://、測試網域及本機 HTTP 導航（ERR_BLOCKED_BY_ADMINISTRATOR）。因此改為將本地生成的 HTML 直接載入 Chromium DOM 驗證，沒有把它發布至網路。一般 HTTP 測試程式仍保留，預設在正常環境執行，並檢查真正 LocalStorage 重載。核心儲存 API 已以記憶體 backend 測試。CI 配置已附，但未在 GitHub Actions 實際執行。未測實體 iPhone/iPad、Safari、WebGPU、舊 eduGame 專案及 Codex 實際載入。不可把本報告視為上述項目的通過證明。
