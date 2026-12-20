# カラダログ Web版

家族向けのブラウザ版です。iPhoneアプリと同じ計算（目標カロリー・PFC、点数、明日やること）を、ヘルスケアなしの手入力で使えます。

## 中身

- `index.html`・`css/`・`js/`・`icons/`：アプリ本体（ビルド不要。このフォルダをそのまま公開するだけ）
- `js/catalog.js`：食品リスト。`KaradaLog/Logic/FoodCatalog.swift` から自動で作ったもの
- `sw.js`：オフラインでも開けるようにする仕組み

## データの保存先

各自のスマホのブラウザの中（localStorage）だけです。サーバーには何も送りません。
ブラウザのデータを消すと記録も消えるので、「設定 → バックアップを書き出す」で保存できます。

## 手元で動かす

```bash
python3 -m http.server 8766 --directory web
```

ブラウザで http://localhost:8766 を開きます。

## 公開する（無料）

このフォルダの中身を、無料の静的ホスティングに置きます。

- GitHub Pages：公開リポジトリに `web` の中身を入れ、Settings → Pages で公開
- Netlify Drop：app.netlify.com/drop に `web` フォルダをドラッグ（無料アカウントで残る）

公開したURLを家族に送り、Safari（Androidは Chrome）で開いて「ホーム画面に追加」してもらいます。
更新するときは、同じ場所にファイルを上書きするだけです。家族側は次に開いたときに新しくなります。
