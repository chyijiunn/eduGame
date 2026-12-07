# 選用整合：不需要執行即可使用 Skill
- 若希望 Codex 進入 eduGame 專案時讀到入口，將 `AGENTS-root-snippet.md` 內容合併至儲存庫根目錄 `AGENTS.md`；若原本不存在，可用該段建立檔案。不要覆蓋原有內容。一般 ChatGPT 仍需能存取儲存庫並依需求讀取。
- 若希望 GitHub Actions 自動測試工具箱，將 `edugame-skill-check.yml` 複製到儲存庫根目錄 `.github/workflows/edugame-skill-check.yml`。先確認 Actions 設定、用量及權限。只對 skill 變動或手動觸發，無部署、無寫入權限；不測試其他遊戲。範本尚未實際於 GitHub Actions 運行。
- 不要將 skill/LICENSE 移到儲存庫根目錄；其授權不涵蓋原有 eduGame 網頁。
- 若 GitHub Pages 發布整個儲存庫，skill 檔案也可能被直接讀取；請勿提交私密資訊。上傳 skill 不需要變更現有 Pages 設定。

參考：
- https://developers.openai.com/api/reference/cli （Codex 預設 Skill 安裝位置）
- https://docs.github.com/en/actions/concepts/workflows-and-actions/workflows （GitHub Actions 工作流程位置）
