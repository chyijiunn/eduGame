Rapier 3D compat 0.19.3：預設先嘗試 libs/rapier/rapier.mjs，失敗改讀鎖版 CDN。因環境無法下載 npm 套件，本 ZIP 未內附 WASM。若需本地化，在有 npm 與網路的電腦執行 sh tools/install_rapier.sh（不覆蓋現有套件），並將 libs/rapier/ 與 LICENSE 一起發布。Finder 更新時請保留已安裝的 libs/rapier/。

JSCAD modeling 2.12.1：本機 `libs/jscad/jscad-modeling.min.js` 優先，UNPKG 固定版本備援。ZIP 未附第三方 bundle；`sh tools/install_jscad.sh` 可選本地化，保留 LICENSE。
