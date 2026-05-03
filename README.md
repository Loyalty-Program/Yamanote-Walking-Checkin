# 山手線徒歩チェックイン

App version: v0.2.0

山手線徒歩一周中に、各駅の到着時刻、駅間の所要時間、累計時間、チェックイン時点の位置情報を記録するReact + TypeScript + Vite製Webアプリです。サーバー通信は行わず、データはLocalStorageに保存します。

## 主な機能

- 山手線30駅のルートデータ
- 開始駅と進行方向の選択
- スタート時に開始駅ログを自動作成し、次の駅からチェックイン開始
- スタート時刻、駅ごとのチェックイン時刻、区間時間、累計時間、総合時間の記録
- チェックイン時のGeolocation APIによる緯度、経度、精度、位置取得時刻の保存
- 位置情報取得失敗時もチェックイン継続、失敗理由を保存
- 直前チェックイン取り消し
- 到着時刻の手動修正と全時間の再計算
- 0から10の疲労度、メモの任意記録
- 開始後、進行中、完了後のリセット / 最初からやり直す
- チェックイン画面での進捗、経過時間、直近区間、最後のチェックイン表示
- 最短区間、最長区間、平均区間時間、最大疲労度の表示
- BOM付きUTF-8 CSV出力、JSON出力
- PWA対応、保存済みデータのオフライン閲覧

## バージョン確認

設定 / データ出力画面の下部に `App version: v0.2.0` を表示します。iPhone側で古いPWAキャッシュが残っている場合は、この表示で最新版か確認できます。

## ファイル構成

```txt
Yamanote-Walking-Checkin/
├─ public/
│  ├─ manifest.json
│  ├─ sw.js
│  └─ favicon.svg
├─ src/
│  ├─ App.tsx
│  ├─ App.css
│  ├─ constants.ts
│  ├─ index.css
│  └─ main.tsx
├─ index.html
├─ vite.config.ts
└─ package.json
```

## 開発

```bash
npm install
npm run dev
```

## ビルド

```bash
npm run build
```

生成物は `dist/` に出力されます。

## GitHub Pagesへの公開

このリポジトリ名は `Yamanote-Walking-Checkin` を想定しています。`vite.config.ts` の `base` は次の通り設定済みです。

```ts
base: '/Yamanote-Walking-Checkin/'
```

公開手順の例:

1. GitHubに `Yamanote-Walking-Checkin` リポジトリを作成
2. このプロジェクトをpush
3. GitHub Actionsまたは手元で `npm run build`
4. `dist/` をGitHub Pagesの公開元に設定、またはActionsでPagesへデプロイ

iPhone Safariでは公開URLを開き、共有メニューから「ホーム画面に追加」でPWAとして利用できます。

## 注意

位置情報はスタートボタンまたはチェックインボタンを押した時点のみ取得します。常時GPS記録、バックグラウンドGPS、外部API通信は行いません。
