# v0.1.0 驗證結果（2026-12-11）
- Python 標準庫單元測試：8/8 通過。使用暫存的模擬 skill 目錄，涵蓋路由、缺少 Skill、未核實路徑、無效任務、路徑越界、版本證據、重複 ID。
- 獨立安裝包檢查：因未包含既有 skill/，正確回報 10 項缺少檔案（入口、README、8 個 Skill）；這不是完整 eduGame 安裝驗收。
- 實際 GitHub 只讀查閱：skill/README.md、skill/AGENTS.md 為 v0.6.0；根 AGENTS.md 與 CLAUDE.md 查詢回傳 404。
- 未測：完整 GitHub checkout 安裝、真實各專案版本與路徑、實際 Agent 規則載入、模擬系統實機回歸。

# v0.2.0 驗證結果（2026-12-12）
- Python 單元測試：15/15 通過（原 8 項及新增 7 項）。使用暫存的模擬 Skill 目錄，並非完整 repo 整合測試。
- 新增測試：模擬路由去重、GIS 路由、已登記模擬專案的 UI 修補、非模擬 UI、強制模擬路由、缺失規範檔偵測、22 項驗收 ID 與報告模板一致。首次測試將預期項數誤寫為 21，修正為實際 22 後全數通過；未刪除任何驗收項。
- Markdown 本地相對連結檢查通過；ZIP 完整性與原始 v0.1 檔案保留檢查另於包裝時執行。
- 實際讀取 GitHub main 根 AGENTS.md、homeRepo/AGENTS.md、skill/AGENTS.md、edu-simulation/SKILL.md、skill/knowledge/sources.md。兩份入口與 v0.1 基準內容相符；尚未比對完整 GitHub checkout 的其他檔案。
- EPUB 直接檢視相關章節與版權資訊；Wiki 為自行整理的觀念與工程方法，未包含書籍原檔或摘錄。
- 未測：完整 repo 安裝、各 Agent 實際載入、新規範在具體模擬頁面的數值/裝置驗收及部署。這些不能由中樞測試替代。
