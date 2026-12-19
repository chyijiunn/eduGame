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

# v0.3.0 驗證結果（2026-12-19）
- 基準：原 v0.2 ZIP 與 GitHub main 的根 AGENTS.md + homeRepo 30 個檔案逐一比較 Git blob SHA，全相同，無單邊檔案。不是其餘 repo 的完整 checkout。
- Python 單元測試：20/20 通過（原 15 項及新增 5 項）；涵蓋兩組關卡、缺失文件、模板 ID、近期專案路由，保留原 22 項 SIM-AC。測試 fixture 非原專案驗收。
- 使用 GitHub 實際取得的 Skill 入口、README 和八個 Skill 文件，於獨立暫存安裝目錄執行 check.py：0 errors、36 WARN（12 個專案各自未核實路徑、來源版本及部署版本）。實際專案未包含在測試目錄；未宣稱全 repo 安裝。奇蝦 UI 路由實際列出 SIM/WEB/COPY 文件，無缺失。
- ZIP 不含 Skill；獨立檢查會提示既有 Skill 十個檔案不存在，屬預期。純本機相對 Markdown 連結 47 個全有對應檔。
- 五個案例的既有規格/報告只閱讀，未執行其實際應用、真機及數值測試。未執行 Codex/Claude 真實載入、GitHub 推送或部署，也未對整站和所有權利來源做法律清權。

# v0.3.1 / Skill v0.7.0 結構與回歸驗證（2026-12-19）
- HomeRepo 單元測試 24/24 通過；原 20 項保留，新增 data 路由、Gyro 預設、非資料 UI 不載入 data、缺資料清單檢查。
- 暫存安裝：使用本更新包及 GitHub 實讀的其他必需 Skill 檔案。skill/tools/validate.py 通過九個 Skill header、必需文件、示例 HTML、ID 與離線資源檢查；原 core.test.cjs 8/8 通過。HomeRepo check.py 0 errors、36 既有路徑/版本/部署警告；Gyro data 路由無 MISSING。此非已推送或全站測試。
- Gyro v0.75 既有 TEST-REGRESSION、TEST-WORKSHEET、TEST-EXPORT 三組重跑成功；合成與 mock 測試範圍詳見 skill/observations/gyro-data-2026-12-19.md。Canvas 專項依原報告（本次未重跑），實機和實體獨立驗效仍未測。
- 本包不改公開網頁、舊核心 JS、第三方權利或既有資料，未實際載入 Agent 或部署。
