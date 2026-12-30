# Iroha（いろは）

[Shiki](https://github.com/ks250206/shiki-lang) Edition 2026 と [Miyabi](https://github.com/ks250206/miyabi) で使えるフォーム部品とダイアログです。ライト・ダークのテーマと、日英を切り替えられる予約フォームのカタログを同梱しています。

![日本語のライトテーマで通常・無効・送信中・エラーを比較](docs/catalog.png)

[英語のダークテーマ](docs/dark.png) · [スマートフォンのダイアログ](docs/dialog.png) · [カタログの Shiki コード](examples/catalog/src/lib.shiki)

## カタログを試す

[Shiki CLI 0.14.1](https://github.com/ks250206/shiki-lang/releases/tag/v0.14.1)、Node.js 24、Git、Bash で動作確認しています。開発・ビルドとも Python は不要です。

```sh
git clone https://github.com/ks250206/iroha.git
cd iroha
npm ci
npm start
```

[http://127.0.0.1:3000](http://127.0.0.1:3000) を開きます。別のポートを使う場合は `PORT=3100 npm start` を実行します。

1. Tab で「予約フォームを開く」へ進み、Enter を押します。予約名にフォーカスが移ります。
2. 空のまま Enter を押すと [kensa](https://github.com/ks250206/kensa) の検証結果が項目別に表示されます。予約名に「朝会」と入力し、Tab で会議室へ移って矢印キーで選択します。
3. Space でリマインダーを切り替え、Tab で「予約する」へ進んで Enter を押します。保存後、元のボタンから予約を編集できます。
4. 編集途中に Esc を押すと変更を破棄し、元のボタンに戻ります。ヘッダーの EN と月のボタンで言語とテーマを切り替えられます。

カタログでは送信待ちをタイマーで再現します。予約はページ内にだけ保持し、再読み込みでリセットします。「無効」と「送信中」のカードは状態を比較するための固定例です。

## アプリへの導入

アプリと同じ親ディレクトリに Iroha を置き、上記の手順で依存関係を取得してからアプリ側で実行します。Miyabi は [PR #2](https://github.com/ks250206/miyabi/pull/2) のコミットに固定しています。カタログだけが kensa の [PR #2](https://github.com/ks250206/kensa/pull/2) に依存します。

```sh
shiki add miyabi --git https://github.com/ks250206/miyabi.git --rev b7b173c3f8327489592595447b9468d911740a10
shiki add iroha --path ../iroha
```

例えば `src/lib.shiki` に入力部品を定義します。

```shiki
import iroha
import miyabi.{Node}

pub fn view(name: String) -> Node {
  let field = iroha.Field {
    id: "booking-name", label: "予約名", action: "rename",
    hint: "2文字以上", required: true, ..
  }
  iroha.text_field(field, name, "例）朝会")
}
```

```sh
(cd ../iroha && npm run build)
mkdir -p public/host
shiki build src/lib.shiki --target js -o public/app.mjs
cp ../iroha/dist/host/*.mjs public/host/
cp ../iroha/styles/iroha.css public/
```

次の内容を `public/index.html` に保存し、`public/` を HTTP で配信します。Iroha の `mount` が Miyabi のマウントと、描画後のチェック状態・フォーカスの同期を担当します。

```html
<!doctype html>
<html lang="ja">
<meta charset="utf-8">
<title>予約名</title>
<link rel="stylesheet" href="./iroha.css">
<main id="app" class="iroha" data-theme="light"></main>
<script type="module">
  import { view } from "./app.mjs";
  import { signal, derived } from "./host/state.mjs";
  import { mount } from "./host/iroha.mjs";

  const name = signal("");
  const destroy = mount(document.querySelector("#app"), derived([name], view),
    (action, value) => {
      if (action === "rename") name.set(value);
    });
</script>
</html>
```

## 部品とテーマ

| Shiki API | 動作 |
| --- | --- |
| `button(Button)` | 既定は通常ボタン。フォーム送信には `submit: true`、送信中は `busy: true` で二重操作を防ぎます。 |
| `text_field(Field, value, placeholder)` | 入力のたびに文字列を渡します。 |
| `select(Field, value, options)` | 選択肢は値と表示名のペアの配列です。変更時に値を渡します。 |
| `checkbox(Field, checked)` | 表示は Bool で制御し、変更時は文字列 `"true"` または `"false"` を渡します。 |
| `field_error(id, message)` | エラーを `role="alert"` で表示します。各入力部品は `Field.error` から自動で呼び出します。 |
| `dialog(Dialog, children)` | ネイティブのモーダルを開き、Tab と Shift+Tab を内部で循環させます。Esc と閉じるボタンは `close_action` を通知します。 |

- `Field.id` はページ内で一意にします。ラベルは `for`、説明とエラーは `aria-describedby` で関連付けます。ID の末尾に `-hint` と `-error` を付けた名前は部品が使います。
- ダイアログは開閉を通じて同じ位置に置き、`Dialog.open` を状態で制御します。`initial_focus` に内部要素の ID を指定し、`close_action` を受けたら `open` を false に戻します。フォーカスの復帰先は開く前の要素です。画面の破棄時には `destroy()` を呼びます。
- [styles/iroha.css](styles/iroha.css) の `.iroha` に `data-theme="dark"` を指定するとダークテーマになります。`--ir-accent`、`--ir-space-2`、`--ir-font`、`--ir-outline` などを上書きして配色・余白・文字・フォーカス表示を変更できます。

## 検証

```sh
npx playwright install --with-deps chromium --only-shell
scripts/check.sh
```

既存の Chromium を使う場合は `CHROMIUM_PATH=/usr/bin/chromium scripts/check.sh` を実行します。CI ではライブラリとカタログの `shiki fmt --check`、`shiki check`、`shiki lint`、`shiki test` に続いて、生成した JavaScript を Playwright で操作し、axe-core で両テーマとエラー表示を検査します。

## サーバーから届いた複数のエラー

カタログの「サーバーの検証結果」で主催者と参加者を入力し、「エラー応答を試す」を押します。[アプリ側の例](examples/catalog/web/app.mjs) は固定の応答を渡します。実際の HTTP 通信はアプリが行い、応答中の `path`、`code`、`args` を [receive](examples/catalog/src/lib.shiki) に渡します。

`/organizer/name` は入れ子、`/guests/0/name` は配列の先頭です。空のパスや対応する欄のないエラーはフォーム全体に表示します。同じ欄のメッセージは受信順にまとめ、入力を保って最初の不正な項目にフォーカスします。日英の切り替えで表示を更新し、編集時には前の応答を消します。

## ライセンス

[MIT](LICENSE)。変更点は [CHANGELOG.md](CHANGELOG.md) に記録します。
