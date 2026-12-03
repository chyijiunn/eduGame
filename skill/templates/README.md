# 核心模組使用方法（給開發代理）
`core.js` 不依賴第三方函式庫，瀏覽器內嵌後提供 `EduGame`，Node 可用 require。優先複製適用函式至目標，不覆蓋既有物理引擎。

| API | 用途 / 注意 |
|---|---|
| `rng(seed)` | 32 位非負整數 Seed；回傳產生器，每次呼叫得 [0,1)。不可作為密碼學用途。 |
| `clock({dt,maxSteps,maxFrame})` | `advance(realSeconds,rate,step)` 呼叫固定步長；回傳 steps、simulated（排程步長合計）、discarded（超載捨棄的模擬秒數）、pending；step 回傳 false 停止。模型自己的時間才是權威；最後一步可能短於 dt。 |
| `storage(key,version,validate,backend)` | `load(fallback)`、`save(data)`、`clear()`；失敗不拋例外。資料版本或驗證失敗退回預設；需要跨版本遷移時由目標專案實作。 |
| `eventLog(limit)` | `add(time,type,detail)`、`list()`、`clear()`；有界 JSON 事件紀錄。僅紀錄，不自動排程或完整重播。 |
| `csv(rows)` | CSV 跳脫及基本試算表公式注入防護。敏感資料不應交給它匯出。 |
| `sliding(mu,v0)` | 一維動摩擦解析模型，範例專用；不適合車輛、陀螺或碰撞。 |
| `target(seed,v0)` / `score(distance,goal,tolerance)` | 範例挑戰目標與距離評分；其他任務需另定指標。 |

`lab.html.in` 為示範可修改的原始碼，`python tools/build.py` 將核心內嵌至 `examples/friction-lab.html`。若整合至其他 HTML，可沿用相同替換方式；避免引用不鎖版的共用網路 JS。此版無通用 3D 引擎、任務編輯器、跨遊戲成就或完整重播系統；以 Skill 指引逐案實作。
