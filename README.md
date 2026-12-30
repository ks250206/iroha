# Iroha（いろは）

[公式ガイド](https://ks250206.github.io/iroha/) · [カタログを触る](https://ks250206.github.io/iroha/catalog/) · [Miyabi のガイド](https://ks250206.github.io/miyabi/)

[Shiki](https://github.com/ks250206/shiki-lang) Edition 2026 と [Miyabi](https://github.com/ks250206/miyabi) で使える UI 部品集です。入力、データ表示、ナビゲーション、通知の部品と、ライト・ダークのテーマを備えています。会議室の予約を例に全部品を操作できる、日英対応のカタログも同梱しています。

![日本語のライトテーマで通常・無効・送信中・エラーを比較](docs/catalog.png)

![期間と状態で絞り込める予約一覧と、複数選択・日付・ファイルの入力部品](docs/components.png)

[英語のダークテーマ](docs/dark.png) · [スマートフォンのダイアログ](docs/dialog.png) · カタログの Shiki コード（[予約フォーム](examples/catalog/src/lib.shiki)・[部品一覧](examples/catalog/src/gallery.shiki)）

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

「データ表示」では、期間や状態で予約を絞り込み、並べ替えと確定ができます。行を選ぶとまとめて取り消せます。行の「操作」から詳細のドロワーを開けます。

カタログでは送信待ちをタイマーで再現します。予約はページ内にだけ保持し、再読み込みでリセットします。「無効」と「送信中」のカードは状態を比較するための固定例です。

## アプリへの導入

アプリと同じ親ディレクトリに Iroha を置き、上記の手順で依存関係を取得してからアプリ側で実行します。Miyabi は [PR #9](https://github.com/ks250206/miyabi/pull/9) のコミットに固定しています。カタログだけが kensa の [PR #2](https://github.com/ks250206/kensa/pull/2) に依存します。

```sh
shiki add miyabi --git https://github.com/ks250206/miyabi.git --rev 851ef7d21de4f866ae5eb5a372430c74391370c4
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

次の内容を `public/index.html` に保存し、`public/` を HTTP で配信します。Iroha の `mount` が Miyabi のマウントと、描画後のチェック状態・フォーカスの同期、タブやメニューのキーボード操作を担当します。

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

通信や待ち時間があるアプリでは、Miyabi の `start` に Iroha の `mount` を渡します。`update` から処理を頼む書き方は、[Miyabi のガイド](https://ks250206.github.io/miyabi/guide/data/)にあります。

```js
import * as app from "./app.mjs";
import { start } from "./host/app.mjs";
import { mount } from "./host/iroha.mjs";

start(document.querySelector("#app"), app, { mount });
```

## 部品とテーマ

[公式ガイド](https://ks250206.github.io/iroha/)では、部品ごとにページ上で動かしながら、コードと設定を確認できます。

### 入力

| Shiki API | 動作 |
| --- | --- |
| `button(Button)` | 既定は通常ボタン。フォーム送信には `submit: true`、送信中は `busy: true` で二重操作を防ぎます。見た目は `secondary`、`quiet`、`danger`、`small` で変えます。 |
| `text_field(Field, value, placeholder)` | 入力のたびに文字列を渡します。 |
| `input_field(Field, InputKind, value, placeholder)` | メール、パスワード、検索、電話番号、URL、日付、時刻の標準入力欄です。 |
| `text_area(Field, value, placeholder, rows)` | 複数行の文字列を渡します。 |
| `number_field(Field, value, Bounds)` | 入力途中の空欄も扱えるよう、値は文字列です。範囲の検証はアプリで行います。 |
| `slider(Field, value, Bounds)` | 動かすたびに整数を文字列で渡します。`Bounds.unit` を値の後ろに表示します。 |
| `select(Field, value, options)` | 選択肢は値と表示名のペアの配列です。変更時に値を渡します。 |
| `combobox(Field, value, options, placeholder, empty)` | 文字で絞り込める選択欄です。候補を選んだときだけ値を渡し、選ばずに離れると元の表示に戻します。候補がない場合は `empty` を表示します。 |
| `multi_combobox(Field, values, options, placeholder, empty, remove_label)` | 複数を選び、タグで表示します。候補とタグの × は、どちらも切り替える値を渡します。空の入力欄で Backspace を押すと最後のタグを外します。 |
| `checkbox_group(Field, values, options)` | 複数を選びます。切り替えた項目の値を渡します。 |
| `date_picker(Field, Calendar, placeholder)` | 日付か期間（`range: true`）をカレンダーから選びます。矢印、Home、End、PageUp、PageDown で移動します。 |
| `file_field(Field, FileInput)` | クリックかドロップでファイルを選びます。ファイル名を改行区切りで渡します。 |
| `radio_group(Field, value, options)` / `segmented(...)` | 1つを選びます。`segmented` は短い選択肢を横一列に並べます。 |
| `switch(Field, checked)` | すぐに反映される設定に使います。渡す値は `checkbox` と同じです。 |
| `checkbox(Field, checked)` | 表示は Bool で制御し、変更時は文字列 `"true"` または `"false"` を渡します。 |
| `field_error(id, message)` | エラーを `role="alert"` で表示します。各入力部品は `Field.error` から自動で呼び出します。 |

### データ表示

| Shiki API | 動作 |
| --- | --- |
| `card(Card, children)` | 見出しと説明の付いた枠です。見出しの階層は `level` で指定します。 |
| `table(Table, rows)` | 行はキーとセルの組です。並べ替え可能な列は、見出しを押すと列の ID を渡します。並べ替えはアプリで行い、`Column.sort` に向きを設定します。`id` と `select_action` を指定すると行を選べます。 |
| `calendar(Calendar)` | パネルに入れずに 1 か月を表示します。値は `YYYY-MM-DD`、月は `YYYY-MM` です。`min`、`max`、`unavailable` で選べない日を指定します。 |
| `stat(label, value, note, Tone)` | 数値を大きく表示します。 |
| `badge(label, Tone)` / `avatar(name)` | 状態の短いラベルと、名前の頭文字です。 |
| `progress(label, value, max)` / `spinner(label)` / `skeleton(lines)` | 進み具合と読み込み中の表示です。 |
| `empty_state(title, message, actions)` | データがないときの案内です。 |

### ナビゲーション

| Shiki API | 動作 |
| --- | --- |
| `tabs(Tabs, items)` | 左右の矢印、Home、End で切り替え、タブの ID を渡します。 |
| `accordion(group, sections)` | 開閉はブラウザが保持します。`group` を指定すると、開くのは1つだけになります。 |
| `breadcrumb(label, items)` | リンクと表示名の組を並べます。最後の項目が現在のページです。`javascript:` などのリンクは文字だけを表示します。 |
| `pagination(Pagination)` | ページ番号を文字列で渡します。離れたページは「…」に省略します。 |
| `steps(label, current, labels)` | 手順の進み具合です。`current` は 0 から数えます。 |

### 通知と重ね表示

| Shiki API | 動作 |
| --- | --- |
| `alert(Alert)` | ページ内のお知らせです。`Tone.Danger` は読み上げに割り込みます。 |
| `toasts(label, close_label, close_action, items)` | 画面の隅に通知を重ねます。閉じるボタンか `timeout` ミリ秒の経過で通知の ID を渡すので、アプリが配列から除きます。操作中の通知は時間が過ぎても残します。 |
| `menu(Menu, items)` | 上下の矢印、Home、End、Esc と、項目の頭文字で操作し、選んだ項目の値を渡します。`separated` で項目の上に線を引きます。 |
| `popover(Popover, children)` | ボタンの下に任意の内容を開きます。中のボタンを `closes_popover(id, button)` に渡すと、押したときに閉じます。 |
| `confirm(Confirm)` | 取り消しや削除の前に確認します。最初のフォーカスはキャンセル側に置き、Esc もキャンセルとして扱います。 |
| `tooltip(id, message, child)` | ホバーとフォーカスで補足を表示します。Esc で隠せます。 |
| `drawer(Dialog, children)` | 画面の端に開くダイアログです。使い方は `dialog` と同じです。 |
| `dialog(Dialog, children)` | ネイティブのモーダルを開き、Tab と Shift+Tab を内部で循環させます。Esc と閉じるボタンは `close_action` を通知します。 |

### 使い方の注意

- `toasts` は通知がないときも同じ位置に描画します。後から領域ごと追加すると、最初の通知が読み上げられないことがあります。モーダルを開いている間も通知を手前に表示し、内容をモーダル内で読み上げます。ただし、その間は通知の閉じるボタンを押せません。
- 複数選択の値は配列でアプリが持ち、受け取った値を `toggle_value(values, value)` で切り替えます。表の行選択では、見出しのチェックボックスは空文字を渡します。その場合は表示中の行のキーを `toggle_all(selected, keys)` に渡します。
- 期間は `pick_range(start, end, date, unavailable)` で更新します。1 回目が開始日、2 回目が終了日です。間に選べない日を含む場合は、選んだ日から選び直します。カレンダーの文言は `japanese_calendar()` か `english_calendar()` を使います。
- `file_field` のファイルの中身は、`mount` に渡す関数の 4 番目の引数 `event` から `event.currentTarget.files` で読みます。ドロップでは `accept` に合わない種類も届くことがあるため、アプリでも確認してください。
- 複数の `menu` が同じ表示名を持つ場合は、`accessible_label` に「朝会の操作」のような区別できる名前を指定します。
- `focusInvalid(form)` を `host/iroha.mjs` から取り込むと、最初の不正な項目へフォーカスを移せます。`radio_group` では中のラジオボタンに移ります。
- `menu`、`popover`、`toasts`、`date_picker` と 2 つのコンボボックスは [Popover API](https://developer.mozilla.org/docs/Web/API/Popover_API) を使います。対応していないブラウザでは使えません。
- すべての部品は `miyabi.render_html` でサーバー側の HTML にできます。[カタログの `server_view`](examples/catalog/src/lib.shiki) がその例です。ブラウザで `host/iroha.mjs` の `hydrate(root, view, dispatch)` を呼ぶと、表示中の要素と入力中の内容を保ったまま、ダイアログの開閉や通知を含むすべての操作ができるようになります。
- `Field.id` はページ内で一意にします。ラベルは `for`、説明とエラーは `aria-describedby` で関連付けます。ID の末尾に `-hint`、`-error`、`-list`、`-panel`、`-option-番号`、`-番号` を付けた名前は部品が使います。`Menu.id` では `-menu`、`Popover.id` では `-panel`、`Calendar.id` では `-title`、`Confirm.id` では `-title`・`-message`・`-cancel`、`Table.id` では `-select-` と `-name-`、`Tabs.id` では `-tab-` と `-panel-` に続く名前も同様です。
- ダイアログは開閉を通じて同じ位置に置き、`Dialog.open` を状態で制御します。`initial_focus` に内部要素の ID を指定し、`close_action` を受けたら `open` を false に戻します。フォーカスの復帰先は開く前の要素です。画面の破棄時には `destroy()` を呼びます。
- [styles/iroha.css](styles/iroha.css) の `.iroha` に `data-theme="dark"` を指定するとダークテーマになります。`--ir-accent`、`--ir-space-2`、`--ir-font`、`--ir-outline` などを上書きして配色・余白・文字・フォーカス表示を変更できます。

## 検証

```sh
npx playwright install --with-deps chromium --only-shell
scripts/check.sh
```

既存の Chromium を使う場合は `CHROMIUM_PATH=/usr/bin/chromium scripts/check.sh` を実行します。CI ではライブラリとカタログの `shiki fmt --check`、`shiki check`、`shiki lint`、`shiki test` に続いて、生成した JavaScript を Playwright で操作し、axe-core で両テーマとエラー表示を検査します。

### ガイドを編集する

ガイドは [docs](docs) にあります。実演の Shiki コードは `docs/demos/src`、本文は `docs/src/content/docs` です。`main` に入ると GitHub Pages へ公開します。

```sh
cd docs
npm ci
npm run dev
```

公開と同じ状態は `SHIKI_BASE=/iroha/ npm run build` と `SHIKI_BASE=/iroha/ npm test` で検査します。導入手順の実行、リンク切れ、説明のないフィールド、実演の起動、明暗両テーマのアクセシビリティを調べます。

## サーバーから届いた複数のエラー

カタログの「サーバーの検証結果」で主催者と参加者を入力し、「エラー応答を試す」を押します。[アプリ側の例](examples/catalog/web/app.mjs) は固定の応答を渡します。実際の HTTP 通信はアプリが行い、応答中の `path`、`code`、`args` を [receive](examples/catalog/src/lib.shiki) に渡します。

`/organizer/name` は入れ子、`/guests/0/name` は配列の先頭です。空のパスや対応する欄のないエラーはフォーム全体に表示します。同じ欄のメッセージは受信順にまとめ、入力を保って最初の不正な項目にフォーカスします。日英の切り替えで表示を更新し、編集時には前の応答を消します。

## ライセンス

[MIT](LICENSE)。変更点は [CHANGELOG.md](CHANGELOG.md) に記録します。
