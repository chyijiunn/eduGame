# PBFScape v0.89.1 測試報告

基準：0.89.zip。保留 Photomap schema、城市 manifest、資料庫與物理公式。

## 通過
- 全部 JavaScript `node --check`。
- Node VM 模擬：4 包共 500 區、128+128+128+116，一次交易；重複匯入不再寫入；錯誤城市整批拒絕、保留先前資料。
- 真實合成 ZIP：Python 生成 500 張 512×512 PNG，四包 DEFLATE，使用原 PMStore.unzip/CRC/checkPNG 通過；不是實際 PRAHA 航照。
- Canvas 模擬：不依賴 WebGL 的影像載入；投影與仿射映射能呼叫 drawImage，有限數字檢查。不是實際像素畫面或 FPS 驗收。
- 河流合成測試：已有水域面及島嶼時，中心線只補外部缺段；同城另有未建水域面的河段仍繪製。

## 限制
- 未實測使用者的四個 ZIP、完整 PRAHA 地圖、實際瀏覽器 IndexedDB 交易、Canvas/WebGL 影像、GPU 駕駛、Safari 與手機效能。
- 水域修正處理河段中心線被全城開關抑制的明確程式問題；真實缺水也可能源於缺少 OSM 資料、未閉合水域、高程遮蔽、精細模型遮蔽。未確認使用者地點的具體根因。中心線補水僅視覺，未修改水深、浮力或碰撞。
- GLB 近地面抑制採保守條件，不保證任意模型不遮蔽。
- Canvas 預算限制時允許部分地面保持原始材質。儲存超過 768 MiB 或瀏覽器配額時需改部署圖資。
- Rapier、Meshopt/Draco 及 0.89 真實效能驗收維持待辦。
