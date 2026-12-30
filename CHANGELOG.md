# 変更履歴

0.x の間は、公開 API を互換性なく変更することがあります。

## 未リリース

### 追加

- 入力部品 `input_field`、`text_area`、`number_field`、`slider`、`combobox`、`radio_group`、`segmented`、`switch`
- 複数選択 `multi_combobox`、`checkbox_group` と、値を切り替える `toggle_value`、`toggle_all`
- 日付と期間 `calendar`、`date_picker`、`pick_range`、ファイル選択 `file_field`
- データ表示 `card`、`table`、`stat`、`badge`、`avatar`、`progress`、`spinner`、`skeleton`、`empty_state`
- ナビゲーション `tabs`、`accordion`、`breadcrumb`、`pagination`、`steps`
- 通知と重ね表示 `alert`、`toasts`、`menu`、`tooltip`、`drawer`、`popover`、`confirm`
- `table` の行選択
- `Button` の `danger`、`quiet`、`small` と、`Field` の `autocomplete`
- 最初の不正な項目へフォーカスを移す host の `focusInvalid`
- すべての部品のサーバー側での HTML 生成と、カタログの `server_view`
- カタログに、並べ替え・ページ送り・行メニューのある予約一覧と全部品の例
- 部品をページ上で試せる[公式ガイド](https://ks250206.github.io/iroha/)
- サーバー側で作った HTML を、入力中の内容を保って引き継ぐ `hydrate`
- `mount` と `hydrate` で、Miyabi の `.plugin` に使う部品を渡す引数
- 通信や待ち時間を Shiki で書く、Miyabi の `start` との組み合わせ

### 変更

- miyabi を `851ef7d` に更新
- チェックボックスとラジオボタンの選択を、`checked` 属性ではなく `Node.check` で渡すように変更

### 修正

- `* { margin: 0 }` のようなリセット CSS があるページで、ダイアログが左上に寄る問題
- アプリが変更を受け付けないとき、チェックボックスとラジオボタンの表示が元に戻らない問題

## 0.1.0

### 追加

- Button、TextField、Select、Checkbox、FieldError、Dialog と、日英・明暗に対応したカタログ ([#2](https://github.com/ks250206/iroha/pull/2))
- サーバーから届いた複数の項目エラーとフォーム全体のエラーを表示する例 ([#4](https://github.com/ks250206/iroha/pull/4))

### 変更

- 対応する Shiki CLI を v0.14.1 に更新
- miyabi を `88b226e` に、カタログの kensa を `2b01c38` に更新
- MIT ライセンスを明記
