# HIDA TERRAIN

飛騨市の3D地形モデルをブラウザで探索する、GitHub Pages向け静的サイトです。

## 公開方法

1. GitHubリポジトリの Settings → Pages を開きます。
2. Build and deployment の Source を **GitHub Actions** に設定します。
3. main ブランチへの更新で自動デプロイされます。
4. Actions の Deploy job が完了すると、 https://koxn-dev.github.io/hida-terrain/ で公開されます。

## 構成

- `index.html` — 画面構成
- `style.css` — ダークテーマとレスポンシブUI
- `app.js` — Three.js / GLTFLoader / OrbitControls
- 3Dモデル — GitHub Release `v1.0.0` の `3D.glb`

## 操作

- ドラッグ：回転
- スクロール：ズーム
- 右ドラッグ：平行移動
- サイドパネル：レイヤー表示切替
- RESET：視点リセット
- AUTO ROTATE：自動回転

Three.jsはCDNから読み込みます。初回表示時はインターネット接続が必要です。3Dモデルは約61.7MBあるため、初回読み込みに時間がかかる場合があります。
