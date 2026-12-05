# PBFScape v0.88.6 — 開發與測試紀錄

## 已執行
- 透過 GitHub 讀取正式 v0.88.5 原始碼，逐一核對 30 個原始碼修改錨點皆唯一（UI 主頁、模型轉換、GLB 解析、Rapier 接點、高程及 README）。
- 從原版 glb() 與 parse() 函數的實際內容擷取測試，套用升版工具中的同一組替換。合成兩個不同取樣色的三角面，確認新增 `_FALLBACK_COLOR`、保留白色 COLOR_0、UV V 軸及重複 UV；新 GLB、0.88.5 UV GLB、原色 GLB 均通過 Python 離線檢核與 Node.js 解析。缺少 JPEG 時檢核報告正確指出問題。
- 外部碰撞：合成 GLB 轉 JSON 成功；Node.js 測試城市版本錯誤、近水平牆面拒絕、預設不啟用、模擬 Rapier 靜態同步開關；合成橋面 7m、原道路 5m，檢核差為 +2.00m，橋面資料不啟用碰撞。此測試使用同步替身，不是真實 Rapier WASM。
- Python 新工具語法、Node.js 新模組與修改後擷取 parser 語法檢查。

## 使用者提供正式 0.88.5.zip 後的完整整合測試
- 已實際套用全部修改，完成完整網站 ZIP，保留原有模組及授權文件。所有 JS/CJS 通過 Node.js 語法檢查，所有 Python 工具通過 compileall。
- Chromium 1366×768 與 390×844：主頁、地圖製作工具、3D 模型實驗共六次內嵌載入，無 pageerror；主頁檢查設定抽屜配色、UV 開關、碰撞預設停用、高程長說明移入 i 與小地圖署名保留。外部 fetch 使用 404 替身，並非實際網路部署。
- 使用完整新版 OBJ 轉換器，合成 OBJ/MTL/PNG 三面（兩面不同貼圖色，一面無效 UV），輸出兩個 GLB 與 JPEG。新版離線檢核無錯；實際瀏覽器 parser（Node VM）驗證兩個逐面備援色與無效 UV 的原色回退。碰撞模組使用替身驗證，不是真實 Rapier。
- Mac .command 及 shell 工具保留可執行權限。

## 尚未驗收／限制
- 測試環境阻擋 HTTP 導覽且不提供 WebGL 2，未驗證實際 GPU UV 繪圖、Rapier WASM、真實城市資料、Safari、實體手機、外部 API 及完整行車回歸。完整 ZIP 不含真實城市、外部資料或金鑰；部署保留既有 cities/、visual 與本機 libs/rapier/。
- 未整合橋面實際替換、AI 道路高程重建、相容物理外部碰撞、Photomap API。外部牆面／橋墩碰撞為附加，不消除原 OSM 估計碰撞。不得使用整體攝影測量模型直接做碰撞。
