# TEST-REPORT — 0.933.1 架構與效能整理

基底：PBFScape_v0.933.zip；本地修改，未部署 GitHub。已閱讀 eduGame AGENTS、homeRepo AGENTS/registry/DEVELOPMENT 與 UI、performance、simulation、deployment Skill。版本 0.933.1 為 0.934 前的維護版，未加入 PPO/SAC/Q-Pensieve/ONNX。

## 驗收結果

- 最終 `node --test tests/*.test.cjs`：111/111，退出 0（41.65 s）。原 107 項保留；其中三項只更新對控制匯出 schema 4 的預期。新增四項：純車流無行人需求/路網/專用時相、短穿越路徑與完整模式區別、結構化複製局部圖及無渲染資源、凹多邊形三角化。
- `tools/test_09.cjs`、`test_091.cjs`、`test_092.cjs`、`test_0921_preview.cjs`、`test_0923_camera.cjs`：五組退出 0，合成或替身資料，非實地交通及 Rapier WASM 驗證。
- `python tests/integration_09331.py`：1366×768、390×844、768×1024、1024×768 全通過。原主頁載入合成圖資並產生交接資料；另開獨立瀏覽器文件執行 CruxFlow 實際 adapter/bridge 原始碼；建置自動啟用具有流向的號誌群組及運行、三種行人模式循環、純車流無行人、2D/3D 切換、Canvas 降級。測試注入序列化交接資料及內嵌 script，並在新駕駛文件注入返回資料測試原始 OSM 圖及停車位置還原。測試環境行政政策阻擋 HTTP/HTTPS/file URL navigation，故**未驗證實際同分頁導航、IndexedDB 跨頁儲存與回讀、串流城市返回**。瀏覽器未提供 WebGL2 context，實際 GPU shader/link/draw、context restore 及硬體效能未驗證；Canvas 降級已驗證。非 Safari 或手機實機。
- `node --check`：修改的主要 JS 通過。
- 原 0.933 ZIP 的 `world/render-gpu.js`、`world/render-frame.js`、`engine/vehicle.js`、`vehicles/parameters.js` 與新檔逐位元組相同；不宣稱修復主頁原本 WebGL 降級或機車加速問題。

## 運作規格與限制

- 同頁籤跳轉，主頁不載入 CruxFlow 交通引擎及其渲染器。局部橋接道路範圍約車輛周圍 ±2.8 km，另保留當前已載入 OSM 元素、必要高程及回程資料。交接記錄存本機 IndexedDB，sessionStorage 僅 token；回程清除；6 小時後不再可讀、下次交接淘汰過期資料。非即時定時刪除。GPS 私密地圖不允許寫入此交接。未新增網路資料傳輸。回到主頁恢復停車位置、圖資及車種，非整個記憶體快照；導航/賽事/即時物理狀態不保證恢復。大圖資的寫入容量及串流回復待部署驗證。
- 路口人流（預設）→純車流→完整人流；切換重置本次實驗並保留道路/交通設定、Seed。模式寫入偏好、實驗與 AI signature。純車流無人流生成或專用人流需求，仍維持斑馬線幾何與車輛安全規則。完整模式取消人口池與建築出入口生成，保留土地用途估計和障礙物；舊底層 legacy API 為歷史測試保留，不由新 UI 選取。
- 路口人流由合法穿越路徑裁切成短路徑；圖資不足時不虛構穿越。完整人流預先快取靜態路徑、有限動態 A* 預算及冷卻，等待行為不變。交通物理維持 0.1s，畫面排程限制每批運算，顯示實際倍率；倍率達不到不假裝完成。尚未量測手機 FPS、記憶體釋放、真實人群堆積、完整模式的所有導航場景。
- 建置後啟用有合法流向的號誌群組，由既有安全時相控制，不同時放行衝突流向；假想群組不代表實地有設置。初次 JSCAD CDN 載入尚未完成時可能先用簡化尺寸，重置或新實驗使用已載入尺寸。WebGL2 是 CPU 投影/排序 + GPU 三角形批次光柵化 + Canvas 文字疊層，不是完整 GPU 3D 深度渲染器；降低 DPR 及詳細模型上限不改碰撞形體。失敗自動 Canvas，i 有降級原因。
- 0.932/0.933 高流量容量問題未證明解決；本版未建立新的有效 AI 交通績效或進階 AI。DQN 工作台保留；核心訓練測試通過，未重新執行部署來源 Worker/IndexedDB 工作台測試。
