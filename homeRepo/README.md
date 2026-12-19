# eduGame homeRepo v0.3.1
AI 開發制度中樞｜適用範圍：maker / eduGame｜2026-12-19

## 安裝（新增式，不重建既有 Repository）
1. 解壓 ZIP，先備份現有檔案。2026-12-19 已比對 GitHub main 根 AGENTS.md 與 homeRepo 30 個檔案，與 v0.2 ZIP 完全相符；若你仍是該版，可合併覆蓋。若後來有其他改動，先核對差異，不盲目覆寫。
2. 放置 `AGENTS.md` 及 `homeRepo/` 到 eduGame 根目錄（與 `skill/`、`games/` 同層）。合併本包內 `skill/` 的新增/修改檔，保留其所有其他內容、網頁、GA4 及部署設定。
3. （選用：本機結構檢查，不是網站部署必要步驟）在本機 eduGame 根目錄執行 `python homeRepo/tools/check.py --root .`（Python 3.10+，標準函式庫，無網路）。檢查輸出是否有 FAIL/WARN。
4. 檢查 `git diff --stat`（新檔另用 `git status --short`）；確認後自行提交及推送。ZIP 本身不用上傳。
5. Claude Code 可選用 `integration/CLAUDE.md` 內容合併至根目錄 `CLAUDE.md`；Codex 通常讀取根目錄 AGENTS.md，仍須確認實際讀取。一般 ChatGPT 不會自動讀 GitHub，需提供入口網址並有可用的讀取工具。

## 可直接貼給 AI
> 本次工作只限 maker / eduGame。請先讀 https://github.com/chyijiunn/eduGame/blob/main/AGENTS.md，依 homeRepo 指示讀取實際專案、相關 Skill 和驗收規則，再執行本次工作。如果未取得入口或原始碼，請明確說明。不要自行推送、發布或修改共用規則。

## v0.3.1：資料 Skill 路由
當任務涉及紀錄、圖表、匯入匯出、比較或儲存時，新增 `--task data`，直接讀 edu-data。實作細節與 DATA-AC 12 項驗收只維護在 Skill，homeRepo 的 W04 仍為整體交付關卡，不重複列細項。此更新包完整含 homeRepo v0.3.1 與 Skill v0.7.0 新增/修改文件，須同時合併，不可刪除原有 Skill 核心、測試、範例及 LICENSE。

## v0.3 新增共同關卡
- [網頁交付](workflow/WEB-DELIVERY.md)（WEB-AC）：免不必要建置、可維護模組、渲染與模型分離、效能、資料/圖表、真實測試及部署。使用 [網頁交付紀錄](templates/WEB-RELEASE-RECORD.md) 或併入既有報告。
- [公開著作權檢查](workflow/COPYRIGHT.md)（COPY-AC）、[第三方來源](THIRD-PARTY-NOTICES.md)、[參考依據](wiki/REFERENCES.md)；使用 [來源紀錄](templates/SOURCE-RECORD.md) 及 [檢核表](templates/COPYRIGHT-CHECKLIST.md)。
- [近期 maker 經驗](wiki/MAKER-LESSONS-2026-12.md)：五個案例，含尚未完成之處與 Skill 更新提案。
- v0.3 初版未更改 Skill；v0.3.1 新增 edu-data 與路由，既有各專案和根 LICENSE 保留。新增的中樞規則為待使用者合併的候選，未推送。

## 模擬頁面必讀（保留 v0.2）
- [製作規範](workflow/SIMULATION.md)（SIM-STD）與 [驗收程序](workflow/SIMULATION-ACCEPTANCE.md)（SIM-AC）是新建、修改與驗收的共同規則。
- [模型規格單](templates/SIMULATION-MODEL-SPEC.md)、[驗收報告](templates/SIMULATION-TEST-REPORT.md) 供各專案複製使用。
- [科學建模 Wiki](wiki/SIMULATION-FOUNDATIONS.md) 保留書目背景，按獨立工程問題組織建模方法；區分原書觀念與工程規範。
- 模擬路由預設涵蓋 simulation/physics/gis 或已登記具有此類任務的專案；新專案純 UI 可用 `--simulation` 明確加入。

## 結構
- `AGENTS.md`：本中樞的詳細工作入口；根目錄另有精簡入口。
- `projects/`：專案索引與狀態管理，不是原始碼副本。
- `wiki/`：技術導航與證據索引；既有知識仍留在 `skill/knowledge/`。
- `workflow/`：開發、權限、驗收、交接、知識升級。
- `tools/`：中樞檢查、任務路由與摘要；原有建置/驗收工具仍留在 `skill/tools/`。
- `templates/`：工作單、交接、經驗提案。
- `tests/`：中樞 CLI 單元測試；不代表專案已驗收。

## 驗證命令
```sh
python homeRepo/tools/check.py --root .
python homeRepo/tools/route.py --root . --task gis --task physics
python homeRepo/tools/route.py --root . --task ui --project pbfscape
python homeRepo/tools/route.py --root . --project gyro-laser-lab --task data
python homeRepo/tools/status.py --root .
python -m unittest discover -s homeRepo/tests -v
```
可加 `--simulation` 強制列入模擬規範及模板，例：`python homeRepo/tools/route.py --root . --task ui --simulation`。

CLI 只讀檔，不上網、不修改、不提交；route 輸出是閱讀清單，不是自動載入或權限授予。若專案路徑尚未核實，先定位，禁止猜測。

## 版本邊界（v0.1、v0.2 歷史）
v0.1/v0.2 保留 Skill v0.6.0，不建立重複 Skill、知識、測試。GitHub 已核對 `skill/README.md` 與 `skill/AGENTS.md`；初版曾遇根 AGENTS.md 與 CLAUDE.md 未取得。v0.2 已查閱 GitHub main 的根 AGENTS.md、homeRepo/AGENTS.md、skill/AGENTS.md、edu-simulation/SKILL.md 及 knowledge/sources.md；兩份入口與 v0.1 基準內容相符。未取得完整最新 checkout，其他同名檔仍須逐檔比對。專案初始索引為 maker 對話摘要，未檢查線上版本及全部實際路徑；未核實者留空。安裝前以本機實況為準。

GitHub Pages / 公開 GitHub：所有本包檔案皆視為可公開。禁止放學生個資、校內文件、金鑰、私密對話、真實個人定位；私人任務細節留在本地受控位置。規則檔不能代替權限控制。沒有授權不得自行新增公開授權或修改既有 LICENSE。

v0.3 已實際比對公開中樞/入口所有 30 個檔案之 blob SHA；未取得完整 eduGame checkout。最新五個案例只檢視提供的開發資料，未重新執行專案測試、未確認線上版本，也未確認 Claude/Codex 真實載入。法律檢查是本包範圍的風險審查，不是全站清權或法律保證。
