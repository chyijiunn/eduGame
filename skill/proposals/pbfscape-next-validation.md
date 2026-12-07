# PBFScape 候選實作（尚未驗證）
- 取得原始碼後先檢查 file accept / gzip / XML / PBF 解碼路由，再選擇原生 PBF 解析或離線轉換；不得只放寬副檔名。
- 針對固定城市區塊建立渲染 mesh 與 collider 的關聯 ID，驗證橋梁與隧道、跨區交接、Rapier 手感；暫不規定必須使用特定物理引擎。
- 航照先以小區域 north-up GeoTIFF 驗證，確認 CRS/仿射、圖層覆蓋、記憶體再擴大。
- OSRM 導航先檢查實際程式與服務條款，測試路線對齊與無網路 fallback。
驗證方式：tests/GIS-CHECKLIST.md；實際程式、資料、結果與容差補齊後才標為 Verified。無需改動其他 maker 專案。
