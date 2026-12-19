# eduGame Skill v0.7.0
科學模擬與教育遊戲 AI 開發工具箱。此版專為既有 eduGame 儲存庫的 `skill/` 子目錄設計。無須新建儲存庫、不需要 API 金鑰，也不需更改 GitHub Pages 設定。

## 教師快速開始
本 v0.7 ZIP 為增量更新（搭配完整 homeRepo v0.3.1），不是完整 skill 副本。已有 v0.6 的使用者合併新增及修改檔，保留原 LICENSE、NOTICE、核心、範例、其他 Skill 與測試。
1. 解壓縮，將整個 `skill` 資料夾放進既有 eduGame 儲存庫根目錄（與 index.html、games 同層）。若已有同名資料夾，先備份並檢查衝突，不要盲目覆蓋。
2. 提交並上傳 skill 資料夾。無須上傳 ZIP 本身，無須修改任何既有網頁或根目錄配置。
3. 把 GitHub 上 `skill` 的網址交給 AI；一般 ChatGPT 對話不會因上傳而自動載入。
4. 可開啟 `skill/examples/friction-lab.html` 試用原有離線示範。

> 請先讀取我的 eduGame 儲存庫中 skill/AGENTS.md，依本次任務讀取 skill/skills/ 內相關 SKILL.md，保留原有功能與單檔 HTML，完成測試並附結果。具有跨專案價值的經驗先整理成更新提案，未經授權不寫回 GitHub。無法讀取就直接說明。

## Codex 與自動化（選用）
本版刻意使用可見的 `skill/skills/`，不是 Codex 預設自動探索的根目錄 `.agents/skills/`。可直接要求代理讀取 `skill/AGENTS.md`；如希望專案自動帶入入口規則，參考 `integration/README.md` 將入口段落合併進根目錄 AGENTS.md。不要覆蓋已有規則。若需要原生 Skill 自動探索，可另外安裝或複製相關 Skill 至 Codex 支援的位置，注意副本需同步。本工具箱的 CI 範本也放在 integration，只有手動放到根目錄 `.github/workflows/` 才會生效。

## 內容
- `AGENTS.md`：入口與工作流程；`skills/`：九個專門 Skill。
- `templates/core.js`：固定步長、Seed、儲存、任務評分、事件紀錄、CSV 等共用函式；`templates/lab.html.in`：可編輯示範原始碼。
- `examples/friction-lab.html`：完成版單檔示範，自由／挑戰／研究模式，含預測、回放、比較、CSV。
- `tools/build.py`：內嵌 core.js 生成單檔；`tools/validate.py`：結構與安全基本檢查。
- `tests/`：Node 單元測試、可選 Playwright 瀏覽器測試、發布檢查表。
- `knowledge/`：已知風險、模型與經驗；`proposals/`：待確認更新提案；`CHANGELOG.md`：本次整合各里程碑。

## v0.7：資料紀錄與匯出
新增 [edu-data](skills/edu-data/SKILL.md)，以 Gyro v0.75 的紀錄、時基、比較、多曲線、CSV/JSON、PDF、SVG 及錯誤回復經驗作為工程背景；詳見 [資料契約](templates/DATA-RECORD-SPEC.md)、[資料驗收](tests/DATA-CHECKLIST.md)、[來源](skills/edu-data/references/SOURCES.md)、[觀察紀錄](observations/gyro-data-2026-12-19.md)。此更新不更改核心程式或任何既有網頁；合併更新包而非刪除/取代整個 skill 資料夾。

## v0.6：真實地圖與城市模擬
新增 `edu-gis` 並擴充 UI、物理、效能、除錯、模擬及部署規範。PBFScape 的問題與需求見 `observations/pbfscape-2026-12-07.md`；未驗證方案見 `proposals/pbfscape-next-validation.md`；地圖驗收見 `tests/GIS-CHECKLIST.md`，技術與授權來源見 `knowledge/gis-sources.md`。僅從 maker 範圍整理，並未修改 PBFScape 網頁。

## 開發者命令（Python 3.10+、Node 20+）
```sh
python tools/build.py
python tools/validate.py
node --test tests/core.test.cjs
# 選用瀏覽器測試；需安裝 Playwright 與 Chromium
python -m pip install playwright
python -m playwright install chromium
python tests/browser_test.py
```
也可設定 `CHROMIUM_PATH` 指定已安裝 Chromium 的路徑。選用的 CI 範本會執行結構、單元及瀏覽器測試；只上傳 skill 不會啟用 CI。所有測試僅驗證這個工具箱與示範，不代表你的舊網頁已經通過。

## 整合政策
優先維持獨立 HTML：將選用的程式內嵌到各遊戲，避免多個正式網頁共用未鎖版的 runtime。不要強制替純觀察模擬加入遊戲關卡。除非明確要求，不啟用分析追蹤；如既有 eduGame 已有 GA4，應保留原設定且檢查隱私及適用法規。此示範沒有 GA4、網路請求或個人資料蒐集。

本版借鑑 OpenGame 的模板與除錯經驗演進思想，未複製其程式或素材；不是 OpenGame 的分支，也不依賴其 AI 模型。來源見 `knowledge/sources.md`。Apache-2.0 授權只適用於本 skill 工具箱的原創內容，不變更 eduGame 既有內容或第三方素材的授權；第三方素材另行核對。正式公開前請確認你接受此授權。
