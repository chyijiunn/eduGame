# v0.82 驗收紀錄

## 實際執行（本次）
- Node 檢查所有 JS 語法通過。
- `test_v081.py`：Chromium 手機尺寸點選 i / Escape、兩頁地點搜尋與座標填入（模擬 Photon 回應）、道路端點 ID、建物分部、拆成兩段的水域 outer ring 與島嶼 inner ring、地圖工具實際匯出 ZIP（CRC 通過）、遊戲實際解碼匯入 ZIP、視覺水域與橋梁暫不進物理、分區模式可重試 Rapier（相容模式測試）、模擬本機目錄重選及確認刪除通過；無 pageerror。資料是合成測試幾何，不是真實布拉格。
- `test_stream.py`：初始 9 區、預讀 25 區、跨區道路/建物去重、記憶體卸載、注入位置切換保持速度/RPM/輪速/時間、固定步進實際跨 500 m 邊界、缺圖邊界保護、場景切換、ZIP CRC 通過。
- `test_browser.py`：AI 車流、號誌相位、AI 完成測試場賽道、計時賽注入座標完成、雙向碰撞動量、單行道/私人道路排除、桌機及手機/平板五種 viewport、無 pageerror。
- `test_touch_garage.py`、`test_garage.py`：四種手機/平板觸控、四車種載荷/加速/煞車、改裝模擬保存、AI 抓地力獨立、競速紀錄分離通過。
- `test_environment.py`：日夜固定步進、午夜、燈光、雨天摩擦與標線、Web Audio 參數及啟停通過。

- `test_rapier_adapter.py`：以假 Rapier API 驗證 UI、自動/共用引擎可用條件、分區不重建 World/玩家 Body、共同靜態碰撞物件保持、移除舊物件及 AI 剛體生命週期。這是程式介面測試，不是真實碰撞或 WASM 物理驗證。
- 城市遷移工具：以測試 praha/ 複製城市、保留原檔，重複執行不重複登記通過。

## 未驗證 / 不包含
- HTTP 測試網址被環境策略阻擋（ERR_BLOCKED_BY_ADMINISTRATOR）。因此上述本機目錄保存採模擬儲存，不宣稱真實 IndexedDB 跨重新整理已通過。實際 ZIP 解析及分區引擎已測。
- 真實 Photon / Overpass、外部 Rapier WASM、Safari 實機、高密度大型城市效能未驗證。未測 GZ 匯入、一般壓縮 ZIP、所有複雜關聯及拖曳角點實機操作。
- 高程、橋隧、多層道路、城門碰撞、水域物理、Rapier 分區/AI 已接入程式但實際物理未驗證；AI 仍為平面近似。本版不附真實城市圖資。
