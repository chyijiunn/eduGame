# SIM DRIVE 開發排程（v0.84.1）

| 版本 | 項目與驗收 |
|---|---|
| v0.84 | 動態世界擴展原型；原始 GPS／預載／ZIP 的共同分區管理，授權來源介面、快取、速度預讀、缺圖安全邊界、同高程基準。正式線上服務尚待部署。 |
| v0.84.0.1 | 修正手動下載重試、退避、持續狀態顯示及優先接合。 |
| v0.84.1 | Geofabrik / Planet OSM PBF 電腦端 Osmium 轉換工具已加入（真實 PBF 待驗證）；使用國家區域資料（台灣、捷克驗證，不限國家）、依範圍切片；保留 way/node ID、relations、橋隧、建築、水域及授權。避免手機讀完整國家 PBF。 |
| v0.84.2 | 大範圍預製地圖與分區讀取；驗證真實台灣／捷克資料 5 × 5 至 10 × 10 km。 |
| v0.84.3 | 長距離駕駛、記憶體、FPS、Safari 與真實 Rapier 測試。 |
| v0.84.4 | 預製圖磚線上來源：評估自訂分區或 PMTiles/HTTP Range，全球索引、版本、資料更新與 CORS。遊戲仍放 GitHub Pages，圖資分離至合適儲存（如 R2，需使用者設定與成本確認）。以台灣及捷克驗證真實資料、自動下載與快取，不依賴公共 Overpass 背景服務。 |
| v0.85 | 高架橋、匝道、地下道、多層碰撞、原始道路連接與合理高程推估；用真實 Rapier WASM 驗證。 |
| v0.86 | 城門、拱門、架空與建築分部、屋頂；真實通行限制。 |
| v0.87 | AI 立體交通網與跨層行駛。 |
| v0.88 | 水域、河岸、橋墩及落水物理。 |
| v0.89 | LOD、背景 worker、持久快取淘汰、效能與記憶體。 |
| v0.9 | 車輛動力、輪胎、懸吊與 Rapier 實測校準。 |
| v1.0 | 真實城市、Safari/行動、網路故障、授權及效能總驗收。 |

資料原則：Planet OSM 與 Geofabrik 提供 PBF 快照/增量資料，不是按 GPS 即時查詢 API。公共 Overpass 不當作公開遊戲背景服務；保留手動小範圍查詢，依各服務條款使用。OSM ODbL 與 DEM 授權分離。來源：https://download.geofabrik.de/ 、https://planet.openstreetmap.org/ 、https://dev.overpass-api.de/overpass-doc/en/preface/commons.html 、https://www.openstreetmap.org/copyright 。
