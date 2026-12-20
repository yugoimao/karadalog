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

## 公開先

https://yugoimao.github.io/karadalog/ （GitHub Pages、リポジトリ yugoimao/karadalog）

家族には、このURLを Safari（Androidは Chrome）で開いて「ホーム画面に追加」してもらいます。

## 更新のしかた

ファイルを直したら、このフォルダで次を実行します（1〜2分で反映されます）。

```bash
git add -A && git commit -m "更新" && git push
```

家族側は次に開いたときに新しくなります。記録はスマホの中にあるので、更新しても消えません。
