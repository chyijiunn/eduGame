# 候選通用經驗 — 畫布重設與 GPU 降級穩定
範圍：maker / PBFScape；候選 edu-performance / edu-debug，未核准合併。

- 問題：Canvas width/height 即使設成同值仍會清除緩衝；以暫時場景物件身分記錄 GPU 失敗，串流建置新物件會使失敗狀態失效。
- 建議：尺寸變更合併到繪製幀，同值不重設；替換幀完成才切換顯示，GPU 降級以穩定場景 ID 鎖定，context restore 採冷卻及重試上限；留手動重試與錯誤計數。不能把不支援幾何偷偷省略。
- 驗證：render-09332.test.cjs 四項規則，browser_09332.py 四尺寸 Canvas 取樣。GPU mock 不是實體 GPU 驗證；Safari 實際閃爍尚未重現，故仍屬提案。正式合併需真實 WebGL/Safari 複測與使用者核准。
- 物理時間：顯示真實牆鐘 FPS、實際模型倍率及未補算量，避免用截斷後 dt 推算 FPS；低速接觸模型需先檢查輪速數值穩定性，不能只提高摩擦/扭力。相關數值證據見 MEASUREMENTS-09332.json。
