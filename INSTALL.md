# 安裝與 GitHub Pages 部署

## 本機執行

1. 安裝 [Node.js](https://nodejs.org/) 22 以上版本。
2. 解壓縮完整 ZIP，保留原有資料夾。
3. Windows 可雙擊 `啟動網站.cmd`。其他環境可在 `sapporo-guide` 資料夾執行 `npm start`。
4. 以瀏覽器開啟 [本機札幌導覽](http://127.0.0.1:5175/)。

網站以 HTTP 讀取 JSON 與 JavaScript 模組。若從檔案總管直接開啟 `index.html`，畫面會提供本機啟動提示。

## 驗證與部署

```sh
npm run check
```

1. 將專案檔案提交至 GitHub 儲存庫根目錄。
2. 在儲存庫的 **Settings → Pages → Build and deployment**，將 **Source** 設為 **GitHub Actions**。
3. 推送至 `main` 或從 **Actions** 手動執行「部署札幌全市導覽至 GitHub Pages」。流程會驗證資料、打包靜態檔案並部署。
4. 部署完成後，**Settings → Pages** 會顯示公開網址。

在支援 WebGL 的瀏覽器中可使用 3D 與自由飛行。WebGL 不可用時，網站會顯示可縮放的平面地圖。

## 選用圖資更新

網站已附快照。需要重新取樣時，在專案根目錄執行以下指令，並將日期改為實際擷取日期。向量轉換需 Python 3，高程轉換另需暫時安裝 `sharp`。

```sh
node --use-system-ca scripts/fetch_sapporo_map.mjs map-sources
python -B scripts/prepare_sapporo_map.py --source-dir map-sources --date YYYY-MM-DD
npm install --no-save --no-package-lock sharp
node --use-system-ca scripts/fetch_sapporo_terrain.mjs data/terrain.json
npm run check
```
