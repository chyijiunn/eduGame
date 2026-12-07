# PBFScape 0.88.5 驗收紀錄

本版基於 0.88.4 正式 ZIP。使用者尚未驗收 0.88.4。本版未重新完成六種交通工具或其他既有模擬的完整回歸測試。

## 實際完成
- Node.js 語法檢查：所有 JS/CJS；Python compileall：工具。
- 合成 OBJ/MTL/UV + 16x16 PNG：原色 GLB 756 bytes；UV GLB 1080 bytes、共用 JPEG、正確 TEXCOORD_0、原 OBJ V 軸轉為 glTF V 軸；1 面及 fallbackColor [210,70,30]。新格式僅支援指定子集。
- 合成 EPSG:32633 投影 OBJ：已知模型原點轉換為城市 (0,0,0)，10 m 東向邊轉為約 (9.983,0,0.134) 城市局部座標；已知 5 m 高差保留。不是實際 Praha 配準。
- 合成 GeoTIFF：500 m 城市、10 m 取樣產生 51×51 格點，基準 240.0 m；南北高程分別 237.729/242.271 m，原城市不改動。JS SDElevation.validate 通過，城市中心相對高程 0。
- Chromium 手機尺寸 390×844：內嵌正式 HTML、CSS、JS，fetch 404 替身，標題 PBFScape、無 pageerror；實際 SDVisual.parse 驗證原色 GLB 及新版 UV GLB、色彩備援。測試未載入真實城市。

## 未驗證／限制
- Chromium 環境未提供 WebGL 2，因此真正 GPU UV 紋理繪圖、FPS、Safari、實體手機未驗證。已加入著色器與 GPU 材質批次，Canvas 備援可讀取模型格式，但本次未完成完整駕駛場景測試。
- 未測試 1.47 GB Praha OBJ、布拉格官方模型、官方 DTM、完整圖資流程或真實 HTTP 服務；既有 GLB 解析保持相容，並非已驗證全部舊城市。官方橋梁／建築獨立物理碰撞未完成。
- Photomap API 未指定供應者、端點、授權及金鑰，未接入；沒有包含任何官方模型、外部照片或金鑰。
- 新 DTM 城市鎖定外圍擴展，避免混用垂直基準。未完成 DTM 城市的真實駕駛驗收。0.88.4 其餘功能原樣保留。
