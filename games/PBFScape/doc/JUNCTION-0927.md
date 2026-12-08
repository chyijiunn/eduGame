# 0.927 — JSCAD 模型庫（待真實套件驗收）

- 主畫面不更換渲染或 Rapier；Junction 設定新增「JSCAD 模型」。選模型、模型預覽，開啟碰撞形體、調寬/長/高倍率 0.5–2，切換 2D/3D 及拖曳縮放。「返回路口」保留建置、流量設定、觀察相機。
- 十二種模型：汽車、公車、貨車、機車、自行車；成人、兒童、老人、輪椅使用者；號誌柱、安全島、防撞柱。尺寸為教學預設，不是各品牌測量或人群統計。施設、交通工具尚未在真實路口配置/生成；號誌顏色展示並非時相。
- `junction/models.js` 使用 @jscad/modeling 2.12.1 primitives / transforms / geom3.toPolygons。單位公尺，JSCAD x/y/z → PBFScape x/z/y。網格採有色多部件幾何，Canvas 正投影；模型尺寸與 OBB 包絡從實際多邊形取得。OBB/SAT 方向與高度區隔為碰撞查詢基礎，不是 Rapier 世界中的動態剛體或 CCD；保守包絡可能誤判輪椅、行人及細長施設的空隙。模型快取至多 96 組，不在每物理步重建。
- `junction-models.json` 匯出十二個模型、尺寸倍率、OBB 與彩色多邊形；`junction.json` 另附模型庫描述及 OBB（不重複完整網格）。若套件尚未載入，記錄 not-loaded。API 可供 0.928 執行時載入，`build(id,scale)`、`intersects(collider,pose,collider,pose)`、`manifest`。
- 外部依賴：首次點「模型預覽」嘗試 `libs/jscad/jscad-modeling.min.js`，失敗才連固定版本 UNPKG CDN。未載入時不生成假 JSCAD 網格，明示錯誤並保留其他操作。ZIP 未含套件，因本環境 npm DNS 失敗；可選擇在有網路/npm 的本機執行 `sh tools/install_jscad.sh`，不覆蓋既有套件。保留本機 JSCAD 和 Rapier 資產及原始 LICENSE。官方說明：https://github.com/jscad/OpenJSCAD.org/blob/master/packages/modeling/README.md （MIT，另有上游版權聲明）；套件固定 https://unpkg.com/@jscad/modeling@2.12.1/dist/jscad-modeling.min.js 。CDN 可能收到通常的 HTTP 連線資訊；不傳送 GPS、圖資或金鑰。真實套件版本需驗收；本次只測替身 API，不聲稱真實 JSCAD 已通過。
- 0.928 UI 提案（不是正式功能）：[互動原型](JUNCTION-0928-UI-PREVIEW.html)，[規劃](JUNCTION-0928-PLAN.md)。
