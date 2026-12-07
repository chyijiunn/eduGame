# v0.89.3 測試報告

基準 0.89.2.zip，修改 maps/expansion.js、maps/stream.js、gameplay/main.js、ui/style.css、HTML 版本與說明；航照、水面、資料格式及車輛物理公式不變。

## 已驗證
- 全部 JavaScript node --check。
- Node VM：實際 SDExpand.rectangle、candidates 和 streamTick 使用 PRAHA 5×4、500 m 格網的合成區塊。前方新區可勝過較大舊矩形；缺區不啟用；靜止車頭及倒車方向；鄰接原牆近角落；自動擴展關閉；官方 DTM 鎖定；競速範圍鎖定；模擬場景切換成功後 bounds 由 x=1250 到 1750；模擬碰撞切換失敗保留舊範圍；邊界訊息區分未配置來源、下載中、競速及關閉。
- Node VM：直接取用既有 syncRapierStatics 函式，模擬 Rapier API 驗證先建新地形及邊界，成功再移除舊碰撞；建置失敗回滾新增碰撞並保留舊碰撞。並非真實 WASM 碰撞測試。
- GitHub PRAHA manifest：5×4 格網 500 m，Mapzen/Tilezen Terrain Tiles，非 officialDTM。未檢查使用者裝置的 API Key、快取或台南舊資料。

## 限制
- 未測試真實 Protomaps／授權遠端服務、瀏覽器行車、Rapier WASM、地形接縫及手機實際效能；外部資料缺失或服務限制時仍保留安全邊界。無新圖資不等同無限開放世界。
- 仍採完整無孔洞矩形工作窗，接合單一新區時側向範圍可能暫時縮小；不新增不連續的地面或假道路。原型 50 km、遠端請求、服務授權及高程同來源限制不變。
- 航照和 GLB 的覆蓋範圍保持不變，外圍使用已有原始地表／基礎圖資。未重做舊城市資料。
