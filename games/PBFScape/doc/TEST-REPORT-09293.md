# PBFScape / CruxFlow v0.929.3 測試報告

基底：PBFScape_v0.929.2.zip。變更 junction/bridge.js、junction/style.css、index.html 的版本及快取參數、新增本版測試與文件；保持 simulation.js 及底層路網生成規則不變。

- node --check junction/bridge.js：通過。
- node --test tests/*.test.cjs：74/74 通過（包含 0.929 人工時相及 0.929.2 斑馬線專項）。
- tools/test_09.cjs、test_091.cjs、test_092.cjs、test_0921_preview.cjs、test_0923_camera.cjs：5 組通過。
- tests/integration_09293.py：1366×768、390×844、768×1024、1024×768 Chromium 全部通過。使用合成雙路口、離線圖資與 JSCAD API 替身，檢查 2D/3D 中心及號誌選取、觸控微移、四顆快捷鈕、2× 初始倍率及完整循環、重置保留場景、移除重複控制、返回圖磚順序、i 診斷節點移入與文字顏色一致、按流量種類過濾道路而未刪除底層路網。無 JavaScript pageerror。
- 尚未以真實 Praha 截圖所示路口、iPhone Safari 實機或真實 JSCAD/Rapier 套件驗收。既有全紅及死鎖問題可能仍發生，並非此次 UI 改版範圍。未變更正式網址或推送 GitHub。
