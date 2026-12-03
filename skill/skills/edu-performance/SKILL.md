---
name: edu-performance
description: "診斷或改善 WebGL、WebGPU、Canvas、粒子、3D 物件、手機效能與記憶體。"
---
# edu-performance

- 先量測基準：裝置、解析度、模型規模、FPS、frame time、實際模型倍率、記憶體（可取得才報）。不可用桌機結果代表手機。
- 優先減少渲染成本：像素比上限、LOD、instancing、批次、可見性裁切、重用陣列及幾何。避免每幀 DOM 更新或分配大陣列。
- 渲染品質可變；科學模型解析度若變，須獨立標明及驗證。不得偷偷刪掉計算粒子以假裝相同精度。
- WebGPU 使用 feature detection、處理 device lost、可用時提供 WebGL/Canvas 降級；明示降級限制。避免要求所有手機支援相同路徑。
- 背景分頁停止或明確定義時間行為；返回時限制牆鐘差值。重置、切換場景時取消 RAF、事件監聽及釋放 GPU 資源。
- 效能門檻由專案與裝置訂定，沒有實測時不承諾 FPS。測試 1×、高倍率、畫質切換及多次重置。
