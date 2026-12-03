# v0.8 測試紀錄
- Node JavaScript 語法檢查通過。
- Chromium DOM：初始 9 區，預讀 25 區，跨區道路與建物去重，區塊卸載，區界切換不改變車輛 x/vx/RPM/輪速/模擬時間（注入位置驗證），實際固定步進自 490 m 駛過 500 m 區界且道路連續，未載入範圍邊界限制，切回測試場通過。
- 地圖工具生成分區並透過瀏覽器下載 ZIP，Python zipfile CRC、manifest 檢查通過；使用合成測試資料。
- 模擬靜態請求、快取命中、缺檔時保留原場景通過。真實 HTTP 導航被環境政策阻擋（ERR_BLOCKED_BY_ADMINISTRATOR）；GitHub Pages、真實 IndexedDB 跨重整持久性未驗證。
- v0.7 回歸：車流、號誌、AI 完成測試場賽道、注入座標計時賽、碰撞動量、單行道/私人道路、5 種 viewport、小地圖比例尺、四車型載荷/加速/煞車、車庫觸控與設定、日夜與濕地、Web Audio 參數均通過；非真實手機或音效聽感測試。
- 未驗證真實城市大量圖資、長時間效能、實體 Safari、外部 Overpass、Rapier WASM。競速鎖定當前 3×3 窗口；非全城動態路徑。無真實台南資料隨附。
