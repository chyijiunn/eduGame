# SIM DRIVE v0.7 測試報告

- Node 語法檢查全部 JS；Chromium DOM 內嵌腳本測試，並非正式部署 HTTP 或實機 Safari。
- `test_browser.py`：交通、AI 完成路線、號誌、碰撞動量、檢查點注入、OSM 單行及私人道路、五種 viewport、小地圖比例尺；通過。
- `test_garage.py`：四車靜止載荷、加速、煞車、模擬保存及遷移、改裝、競速 key、AI 獨立抓地；通過。晴天加速 4 秒：61.72、67.57、61.95、49.18 km/h，與前版一致。
- `test_touch_garage.py`：四種手機／平板觸控尺寸，四車切換及抽屜；通過。
- `test_environment.py`：120 步時鐘跨午夜、自動車燈、雨天各地面倍率、標線額外倍率、Web Audio context 運行及 RPM/負載/換檔目標、抽屜靜音與開關；通過。房車乾燥／雨天 4 秒加速分別 61.72／32.60 km/h（模型數值，非實車校準）。
- 音效測試使用 Chromium Web Audio，未測實際音質及硬體輸出。真實城市長時效能、實際 IndexedDB 持久性、正式 GitHub Pages、Rapier WASM、實體 iPhone Safari 未驗證。未修改 GitHub。
