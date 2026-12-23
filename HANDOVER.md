# 引き継ぎメモ（商品URL巡回くん）

最終更新: 2026-12-23 / 現行版 **v1.4.1**

次のチャットに渡すもの:

1. `shohin-junkai-v1.4.1-full.zip`（全ファイル入り。**これが唯一の正**）
   ※ v0.90.0以前は `katabankakuninvX.Y.Zfull.zip` という名前だった（アプリ名を変える前の名残）
2. このファイル（zipの中にも `HANDOVER.md` として入っている）

### 新しいチャットの最初にやること

```bash
mkdir -p /root/work/shohin-junkai && cd /root/work/shohin-junkai
unzip -oq /mnt/user-data/uploads/shohin-junkai-v1.4.1-full.zip -d /root/work/shohin-junkai
nohup python3 -m http.server 8899 >/dev/null 2>&1 &     # 検証用サーバ
```

検証用テストは別zip（`shohin-junkai-tests.zip`）で渡している。展開先は `/root/work`:

```bash
unzip -oq /mnt/user-data/uploads/shohin-junkai-tests.zip -d /root/work
node /root/work/t91.js        # 動くか確認（サーバが上がっていること）
```

そのうえで **この HANDOVER.md と README.md を読んでから着手する**。
`app.js` は 3,683行あるので、頭から読まずに `grep -n` で該当箇所だけ当たること。

---

## 1. これは何か

型番商品のリサーチ作業を回すための**静的Webツール**。ビルド不要、GitHub Pages にそのまま置ける。
データは `data/products.json` 1本で、**GitHub Contents API 経由で読み書き**する。サーバーは無い。

```
index.html          画面の骨格（ヘッダー・モーダル・トースト等）  326行
app.js              ロジック全部（1ファイル）                  3,683行
style.css           スタイル全部                                935行
data/products.json  データ本体
logo.png / favicon.png
README.md           使う人向けの機能説明（ユーザー向け）
SETUP.md            GitHub連携のセットアップ手順
HANDOVER.md         これ（作る側向け）
```

- **README.md はユーザー向け、HANDOVER.md は開発側向け**。機能を足したら README も直すこと。
- 依存ライブラリ・ビルド・パッケージマネージャは**一切無い**。素のJSのまま保つ。

---

## 2. 作業の進め方（前チャットのやり方をそのまま踏襲すればよい）

### 環境

- 作業ディレクトリ: `/root/work/shohin-junkai`（zipを展開したもの）
- テストスクリプト: `/root/work/t*.js`（52本。`shohin-junkai-tests.zip` で渡している）
  - よく回すもの: **t53**(列管理の並び/非表示) **t54**(列を隠した状態での追加・保存・リロード)
    **t56**(列管理モーダル) **t59**(チェックした商品の列) **t85/t86**(項目管理・項目の増減)
    **t89**(赤系で行が赤くなる) **t90**(出所2行) **t91**(操作列に編集ボタン)
    **t92/t93**(ジャンル一括取得。`window.fetchGenre` を差し替えて実ネットを叩かない)
    **t94**(日本語で取る。`window.fetch` を差し替えて英語/日本語のHTMLを返す)
- ローカルサーバ: `cd /root/work/shohin-junkai && nohup python3 -m http.server 8899 &`
- Playwright: `/opt/pw-browsers/chromium-1194/chrome-linux/chrome` を `executablePath` に指定して使う

### 1サイクルの流れ

1. 要望を読む → 該当箇所を `grep -n` で特定
2. Python のヒアドキュメントで `app.js` / `style.css` を一括置換（下の「地雷」参照）
3. `node /root/work/tXX.js` で検証（新しい観点なら新規テストを書く）
4. 既存テストを回してデグレを見る（列管理まわり＝列の並び/非表示、項目管理＝項目の増減、
   赤行、列を隠した状態での追加・保存、あたりを毎回見ておくと事故が減る）
5. `VERSION`（app.js 7行目）と `index.html` の `verLabel` を上げる
6. `zip -qr /root/work/shohin-junkai-vX.Y.Z-full.zip . -x "*.git*"` → `SendUserFile` で納品
7. 返信は「何を直したか」＋**検証ログの実出力**を短く貼る。日本語。

### テストの書き方の型

```js
const { chromium } = require('playwright');
const pickOpt = async (p, sel, v) => {   // 独自ドロップダウンを選ぶヘルパ
  await p.click(sel); await p.waitForTimeout(200);
  await p.click(`#stMenu button[data-v="${v}"]`); await p.waitForTimeout(300);
};
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1194/chrome-linux/chrome' });
const p = await b.newPage({ viewport: { width: 1700, height: 1000 } });
const errs = []; p.on('pageerror', e => errs.push(String(e)));   // 最後に必ず出す
await p.goto('http://localhost:8899/index.html');
```

- 画面内の関数（`normRank` / `itemsOf` / `allPicks` / `persistLocal` / `renderAll` / `pickTotal` …）は
  `p.evaluate()` からそのまま呼べる。テストデータの仕込みはこれが速い。
- 画像取得を絡めたくないときは `await p.evaluate(() => { window.guessImage = async () => ''; })`。
- スクリーンショットも撮って自分で `Read` して見ること。CSSの案件は数値だけだと判断を誤る。

---

## 3. アーキテクチャの要点

### 3-1. タブは `SECTIONS` 配列で全部決まる

```js
const SECTIONS = [
  { key:"amazon",  label:"amazonランキング", side:"offense",
    urlFields:["urlAmazon","urlRakuten"], accent:"#206acf", tint:"#eef4fd", role:"巡回リスト", … },
  { key:"rakuten", label:"楽天ランキング", side:"defense",
    urlFields:["urlRakuten","urlAmazon"], accent:"#206acf", … },
  { key:"rivals",  label:"楽天ライバル", side:"rival",        // v0.64.0。中身は楽天ランキングと同じ
    urlFields:["urlRakuten","urlAmazon"], accent:"#206acf", … },
  { key:"products", label:"追加した商品", kind:"added",
    accent:"#2b8a63", tint:"#e8f5ee", role:"作業リスト", … },
];
```

- **タブを増やすときは SECTIONS に足して、`side` を持つなら SIDES にも1行足す**
  （`{v,label,cls,sec}`。`cls` は `style.css` の `.sd-*` と `.src-side.sd-*` に色を書く）。
  区分ドロップダウン・出所バッジ・出所の絞り込み・`data.sections` は SECTIONS / SIDES から作るので、
  この2箇所を直せば他は付いてくる。
- **`sideKeyOf()` は `urlFields[0]` で決める**（`side === "defense"` で判定しない）。
  ライバルタブのように defense 以外でも楽天基準にしたいタブがあるため。
- **タブごとの差はSECTIONSのキーで表す**（v0.65.0）。列管理の設定は3つの巡回タブで共通なので、
  タブ固有の違いはユーザー設定ではなく定義側に持たせる。楽天ライバルで使っているもの:

  | キー | 効き方 |
  |---|---|
  | `nameLabel` | 名称列と編集モーダルの見出し（ショップ名） |
  | `catLabel` | 大カテゴリ列の既定の見出し（ランキング2つ＝カテゴリー名 / ライバル＝強さ） |
  | `cats` | 大カテゴリを決まった選択肢のドロップダウンにする（`catList()`）。値がそのまま `category` に入る |
  | `omit` | その列を `rankDefs()` から落とす。編集モーダル（`#fNote` / `#fCat`）と絞り込みボタンも消える。\n    ランキング2タブは `["cat"]`、ライバルは `["note"]` |
  | `urlFields` | URL列の本数と並び。`["urlRakuten"]` なら楽天だけ |
  | `unit` | 帯の数え方（ショップ） |

  `cats` があるタブは絞り込みボタン（`categories()`）と並べ替え（`comparator()`）も選択肢の順に従う。
  **`saveRank()` は画面に出ている項目しか書かない。** 出していない `urlAmazon` や `checkNote` を
  空で上書きすると、タブを移してきた行の情報が消える。

- `kind:"added"` かどうかで表の作りが完全に分岐する（`isAdded(key)`）。
- **`kind:"added"` のタブは3つある**（v1.4.1）。`products`（追加した商品）/ `buylist`（買い付け商品）/
  `bought`（買付済）。違いは **`buyOnly`** だけ:

  | タブ | `buyOnly` | 出すもの |
  |---|---|---|
  | 追加した商品 | なし | **全部**（履歴。どの状態でも消えない） |
  | 買い付け商品 | `"active"` | 先頭でも赤系でも緑系でもないもの（進行中） |
  | 買付済 | `"done"` | 緑系（買い終わった） |

  **仕分けは `buySets()`**（v1.4.1）。値の決め打ちではなく**色と並び順の性質**で分ける
  （先頭＝未着手 / 赤系＝見送り / 緑系＝完了 / 残り＝進行中）。
  決め打ちにすると**ユーザーが項目管理で足した選択肢が漏れる**
  （実際に「買付予定-仕入れ確定」という自作の選択肢が出てこないと報告された）。
  選択肢を足しても何もしなくていいのが利点なので、ここを値の配列に戻さないこと。
  **商品そのものは1か所にしか無い**（タブは絞り込みのビューで、データは動かない）。
  表・列・列管理のグループ（`added`）は**共有**（ユーザーが「共通でよい」と決めた）。
  **商品を数えるところは全部 `picksOfView()` を通すこと**（`allPicks()` を直に使うと買い付け商品タブでも
  全件が出る）。いま通してあるのは `visiblePicks` / `pickTotal` / 役割の帯 / ツールバーの出所フィルタ。
  `buildUrlIndex` だけは `kind === "added"` をまとめて飛ばすので触らなくてよい。
- `side` があるタブには「区分」列が出て、ドロップダウンで**行がタブ間を移動**する（`moveItem`）。
- 色は `accent` / `tint` を CSS変数 `--sec` / `--sec-soft` に流している（`applySecTheme`）。
  **巡回リスト2つ＝青、作業リスト＝緑**（v0.61.0で赤から変更）。役割で色を分けるのはユーザーが明示的に決めた仕様。
  タブ・帯・見出し・日付帯・役割バッジは全部この2値から来るので、**色替えは SECTIONS の2行だけ**でよい。

### 3-2. 列は `rankDefs()` / `ADDED_COLS_OF()` / `pickDefs()` の3系統

| 定義を作る | 使う場所 |
|---|---|
| `rankDefs(key)` | 巡回タブの一覧表（`.rank-tbl`）。amazon / rakuten / rivals |
| `ADDED_STATIC` + `ADDED_COLS_OF()` | 追加した商品の表（`.added-tbl`）。`@st` の位置に項目のぶんが挿し込まれる |
| `pickDefs(key)` | 一覧の行を開いたときの「チェックした商品」表（`.pick-tbl`） |

画面が呼ぶのは、そこに並び順と非表示を当てたあとの
`colsOf(key)` / `pickColsOf(key)`（表示ぶんだけ）と、
`allColsOf(key)` / `allPickColsOf(key)`（列管理パネル用。非表示も含む全部）。

**列の見た目（項目名・幅・揃え・表示/非表示・並び順）は `data.cols` に入っていて products.json 経由で
全端末に同期する**。v0.63.0で持ち方を変えた:

```jsonc
data.cols = {
  rowH, pickRowH,
  labels: { "title": "商品名", "st_check": "隙あり/なし" },   // ← lk 単位。表をまたいで共通
  layout: { rank:{列キー:{w,align}}, added:{…}, pick:{…} },  // ← 表ごと
  order:  { rank:[列キー…], added:[…], pick:[…] },            // ← 表ごと
  hide:   { rank:[列キー…], added:[…], pick:[…] },            // ← 表ごと
}
```

- **項目名は `lkOf(列キー)` で引く。** 同じものを指す列でもキーが違うことがあるので
  （商品名 = `a_title` / `p_title`、操作 = `a_act` / `p_act`）、`LK` で対応付けている。
  ※ v0.87.0で `a_edit` / `p_edit` 列そのものを廃止（編集ボタンは操作列の中へ）。
  古い設定に残っている `a_edit` / `p_edit` は列定義に無いので単に無視される。
  同じキーで両方の表に出る列（`p_aimg` / `a_sales` 等）は lk も同じなので自動で共通。
  **列を足したら LK に載せるか、両表で同じキーにすること。**
- 幅・揃えは `colWidth(c, grp)` / `colAlign(c, grp)`、`alignStyle(cols, grp, …)`。
  幅ドラッグは `<table data-grp>` から書き込み先の表を決める。
- v0.62.0以前の `items[列]={label,w,align,off}` は `normCols()` が移行する
  （項目名は lk へ、幅・揃えは3グループ全部へ配って見た目を保つ）。
**項目名・幅・揃えは必ず `colLabelOf()` / `colWidth(c,grp)` / `colAlign(c,grp)` を通して読む。**
定義配列の `label` / `w` を直接使わないこと（ユーザー設定が無視される）。

**状態列（`a_check`/`p_check`、`a_buy`/`p_buy`）の項目名は1つを共有する。** `ST_COL_GROUP`
（`ST_FIELDS[].cols` から作る）で列キー→同じグループの列一覧を引き、`colLabelOf()` が
グループ内で最後（= `p_*`）から探して最初に見つかった `label` を返す。項目編集で名前を入れた
ときは `colGroup(key)` の全列に同じ値を書く。読み込み時は `unifyStCols()` が食い違いを解消するが、
**合わせる先は必ず `p_*`（チェックした商品）側**。`a_*` に寄せると N件表示で開く表の見出しが
勝手に変わり、ユーザーから「一個前に戻して」と言われる（v0.53.0で実際にやった）。
`p_*` に名前が無ければ両方消して既定に戻す。`stTitle()` も `colLabelOf()` 経由。

### 3-2a. 「チェックした商品」の列（v0.59.0）

`pickDefs()` は「追加した商品」（`ADDED_COLS_OF()`）と同じ顔ぶれを返す（`a_src` だけ無い）。
両モールの画像・URLを持ち、**そのタブの基準側を先**に置く。`a_sales` / `a_rival` / `a_qual` は
added と同じ列キーを使うので、項目名と幅は共通・表示/非表示は別（`hide` がグループごとのため）。

### 3-2b. 列管理（v0.56.0 / UIは v0.57.0）— 表示/非表示と並び順

UIは**画面下半分のパネル**（`#colModal` / `renderColModal()` / `openColModal()`）。
v0.70.0で「表を見ながら触りたい」という要望に合わせて、中央のモーダルから下寄せの板に変えた:
`#colModal{align-items:flex-end;background:transparent;pointer-events:none}` ＋
`.modal-cols{max-height:46vh;pointer-events:auto}`。**後ろを暗くしない・後ろを操作できる**のが要点で、
`pointer-events:none` を外すと表が触れなくなる。背面クリックでは閉じない（✕ / 閉じる / Esc）。1列＝1行の縦リストで、
左から ↑↓ / ☑表示 / 項目名（15em固定） / 幅 / 揃え。並べ替えは `reorder()` を ↑↓ から呼ぶだけ（v0.81.0で番号欄は廃止）。
**上のタブ（`#colTabs`）で1つ選んで、その表だけを出す**（v0.80.0）。選択は `colTab`、
画面のタブが変わったら `colTabView` を見て追従する。いま開いている表には `●`（`.col-tab.mine`）。
**`lab_<状態キー>` のタブは「項目管理」**（v0.83.0）で、選択肢の文言・色を編集する。中身は設定の🏷ラベルと
同じ `renderLabelEditor(boxId, only)`（入れ物と対象を引数で受けるようにした）。
`renderBody()` → `renderColModal()` が走るたびに描き直すと**入力中の文字が消える**ので、
`colLabShown` で「同じ項目を描いてあるなら触らない」ようにしている。
`rank` / `pick` の見本にするタブは、追加した商品タブから開いたときは `amazon` 固定。
v0.56.0ではヘッダー直下のインラインパネルだったが、ユーザーの要望でモーダルにした。
`renderBody()` は開いている間だけ `renderColModal()` を呼び直す（タブで列が変わるため）。

- 定義の配列（`rankDefs()` / `ADDED_COLS_OF()` / `pickDefs()`）は**素の定義**。ここから
  `arrangeCols(defs, group, secKey)` が `data.cols.order[group]` の順に並べ替え、
  `shownCols(list, grp)` が `data.cols.hide[grp]` の列を落とす。
- **グループはタブごと（v0.79.0 / v0.82.0）**。`COL_GROUPS` は巡回3タブ + `added` +
  `pick_<タブ>`（v0.82.0で「チェックした商品」もタブごとに分けた。`pickGroupOf(key)`）、
  振り分けは `colGroupOf(key)`（巡回タブはセクションキーそのもの）。v0.78.0以前は巡回3タブが `rank` を
  共有していたので、`normCols()` が `rank` → 各タブへ一度だけ写して見た目を保つ。
  **幅を読むときにグループを渡し忘れない**（`effWidth(c, grp)` / `alignStyle(cols, grp, …)` /
  `<table data-grp>`）。ここを固定文字列にすると、どのタブでも同じ設定を見てしまう。
- **非表示は `data.cols.hide[グループ]`（列キーの配列）でグループごとに持つ**（v0.58.0）。
  `p_aimg` / `p_rimg` / `p_aurl` / `p_rurl` は added と pick の両方に出る同じキーなので、
  キー単位（旧 `items[key].off`）だと片方を隠すともう片方も消えた。項目名と幅はキー単位のまま
  （どの表でも同じ名前・同じ幅にしたい）。旧 `off` は `normCols()` が全グループの hide へ移す。
- `rank` の**URL列だけは、そのタブの基準側を必ず先に置く**（`arrangeCols` の中で入れ替える）。
  並びが2タブ共通なので、これが無いと楽天基準タブでAmazon URLが先に来てしまう。
- **あとから足した列は、定義上の「ひとつ前の列」のすぐ右に入る**（v0.94.0）。`arrangeCols` は保存された
  `order` に無いキーを以前は末尾（`900 + i`）へ送っていたので、**新しい列が「操作」より右に出ていた**。
  いまは定義順に走って、直前の既知キーの順位 `×1000 + 連番` を振る。**列を足すときはここに頼ってよい。**
- **一度だけの移行は `data.cols.mig.<名前>` のフラグで行う**（v0.94.0で導入）。
  `normCols()` の最後で `if (!out.mig.surl)` のように1回だけ走らせる。`ensureCols()` の
  初期化リストにも `mig` を入れてあるので、消さないこと。
- **行を作る関数は「列キー → セル」の対応表を作って `cols.map()` で並べること。**
  `addedRow()` / `pickPanel()` は元々セルを固定順に書き並べていたので、v0.56.0で対応表に直した。
  ここを固定順のまま増やすと、並べ替え・非表示で列と中身がずれる。
- 列を隠すと**入力欄が存在しなくなる**。保存側は「無い欄は今の値のまま」にすること。
  **編集行の入力欄は `data-pf="<商品の項目名>"` を持たせ、保存は `[data-pf]` を集めるだけ**（v0.59.0）。
  クラス名（`.pe-url` 等）や「両モールかどうか」で分岐していたのをやめたので、どの表・どのモールでも同じ。
  `tr.pick-new` の追加は `val()` で欄の有無を吸収する。
- **編集ボタンは「操作」列の中（v0.87.0）。** 専用の `a_edit` / `p_edit` 列は廃止した。
  通常時は `編集`＋`✕`、編集中は `保存`＋`↩` を同じ `a_act` / `p_act` セルに入れる。
  `tr.pick-new`（＋商品の入力行）の `追加` ボタンも `p_act`。
  **`p_act` を隠すと追加ボタンの居場所が無くなるので、最後の列に置き直すフォールバックがある**
  （`if (!cols.some(c => c.key === "p_act") …)`）。ここの列キーを変えたら一緒に直すこと。

揃えは `alignStyle(cols, grp, tableSel, rowSel)` が `nth-child` の `<style>` を生成して当てている。
**`grp` を渡し忘れない**（固定文字列にするとどのタブでも同じ設定を見る）。
**新しい列や新しいセル中身を足したら alignStyle のセレクタ列挙にも足す**（img / input / .st-sel など個別に指定している）。

### 3-3. ドロップダウンは自前実装

ネイティブ `<option>` は背景色が効かないので、`stButton()` でボタンを描き `openStMenu()` で
`#stMenu`（body直下の単一要素）を開く方式。選択肢は `data.labels` に入り、**文言も色も順番も
設定画面から編集できる**（`renderLabelEditor`）。

**見せ方は閉じているときと開いているときで別**（v1.3.1）。
- 閉じている（選択中）… `.st-sel .st-lb` は `-webkit-line-clamp:2` の2行クランプ。
  **1行＋…にしない**。長い選択肢（「買付予定-仕入れ確定」）でも読めて、列を狭いままにできる。
- 開いている（`#stMenu`）… `white-space:nowrap` で1行。**`#stMenu` はid指定なので
  `.st-menu button` より強い**。ここを `pre-line` に戻すと全部2行になる。
- **メニューの幅はボタンに合わせない**。`.st-menu{width:max-content}` ＋
  `openStMenu` で `box.style.minWidth = ""`。`minWidth = r.width` を復活させると、
  狭い列のときに文言が入らなくなる。
- **区分（`.side-sel`）だけは例外**。ラベルに `\n` が入っていて2段で見せる約束なので、
  `openStMenu` が `#stMenu` に `.for-side` を付け、そこだけ `pre-line` に戻している。

**項目そのものが増減できる（v0.84.0）。** `data.fields = [{key,title}]` が並びの正で、
既定は `ST_DEFAULT_FIELDS`。選択肢は今まで通り `data.labels[key]`。

- 列キーは `fieldCol(key, "added"|"pick")`。**既定の4つは既存キー**（`a_check`/`p_check` 等）を使い続け、
  増やした項目は両方の表で `st_<key>`。既存のユーザー設定（order/hide/layout）を壊さないため。
- 値は `pickVal(p,key)` / `setPickVal(p,key,v)`。既定の4つは `p.check` などそのまま、
  増やしたぶんは `p.st[key]`。**直接 `p[field]` を読まないこと。**
- 削除しても商品の値は消さない（見えなくなるだけ）。`check` / `buy` が消えたときのために、
  色帯・帯のチップは `hasField()` で守ってある。
  ※ 買付が済んだ行を薄くする `.wk-done` は **v0.93.0 で廃止**（読みにくいとユーザーから指摘）。
  `addedRow()` の行クラスからも CSS からも消してある。復活させるなら両方に戻すこと。
- 表のセルは `stCellsFor(p, itemId, where)` が「列キー → セル」で返す。
- **行の色は `pickTone(p)` が決める**（v0.85.0の赤 → v0.96.1で青を追加）。返すのは `"ng"` / `"ok"` / `""`。
  - `"ng"`（`tr.pk-ng`・赤）… **赤系（red / pink）が1つでもある**。**赤が最優先**で、見つけた時点で返す。
  - `"done"`（`tr.pk-done`・緑）… **買付の欄が緑系（green）**。**買付の欄だけ**で決まり、他の項目は見ない。
    赤の次に強い。v1.4.0で追加。
  - `"ok"`（`tr.pk-ok`・青）… **全項目が青系（blue / teal）**。灰や緑が1つでも混ざれば付かない。
    「まだ未調査が残っているのに買い寄りに見える」のを防ぐため、**灰色は許さない**のが肝。
  - 項目が0個なら `""`（`stFields()` が空）。
  - クラス付けは `toneCls(p)`。`pickAlert(p)` は旧名で、`pickTone(p) === "ng"` のラッパとして残してある。
  - 追加した商品・チェックした商品の両方に付ける。ドロップダウンで選び直した直後は再描画しないので、
    `openStMenu` のコールバックで `pk-ng` / `pk-done` / `pk-ok` を**3つとも toggle** している。
    **1つでも抜けると前の色が残る。**
  - **行の緑とタブの地の色がぶつかる。** v1.4.0で「追加した商品」の `accent`/`tint` を
    緑（#2b8a63）から**スレート（#4a5568 / #eef1f6）**に変えた。日付の帯・「今日」のチップ・
    タブの下線は全部 `--sec` から来るので、ここを緑に戻すと買付済の行と見分けがつかなくなる。
  - **何色が青系かは `OK_COLORS`、赤系は `NG_COLORS`。** 判定はユーザーが項目管理で塗った色を見るので、
    色を足すときはこの2つのSetに入れるかどうかを決めること。

```js
const ST_DEFAULT_FIELDS = [
  { key:"rival",   title:"楽天ライバル状況", cols:["a_rival"] },
  { key:"quality", title:"商品品質",        cols:["a_qual"]  },
  { key:"check",   title:"隙あり/なし",      cols:["a_check","p_check"] },  // 基準タブと共通
  { key:"buy",     title:"買付",            cols:["a_buy","p_buy"] },
];
```

`ST_FIELDS` の並び＝設定画面のグループの並び＝表の列の並び、を揃える約束になっている。
選択肢を消したときは `reconcileLabels()` が既存データを先頭の値に付け替えるので、**孤立した値が
残らない**。ここはテスト t32 が見ている。

### 3-2e. 「詳細」列とモーダルの2つの入口（v1.1.0）

モーダルは **2通りで開く**。どちらも同じ `showSupModal(list)` に合流する。

| 入口 | 関数 | `supTarget` | `supKey` |
|---|---|---|---|
| 行の編集中のURL欄の「複数」 | `openSupModal(inputEl)` | 入力欄 | 行から引く（`[data-row]`） |
| 「詳細」列の「確認」 | `openSupFor(key)` | **null** | 引数 |

- **`supCommit()` は `supTarget` が null でも動く**（入力欄の同期だけ飛ばす）。
  ここを `if (!supTarget) return;` に戻すと、詳細から開いたときに何も保存されない。
- **`closeSupModal()` は `supTarget` が無いとき `renderBody()` する**。
  表の「複数 N」バッジや仕入れ先URL列を更新するため。
- 列キーは **`p_detail`**。並びは `@st`（項目）の右・`a_act`/`p_act` の左＝「買付と操作の間」（ユーザー指定）。
  セルは `detailCell(key)`。通常時も編集中も同じものを出す。
- `paintSupHead()` がモーダル左上に **商品名・amazonURL・楽天URL・追加日** を出す。
  `supKey` が null（＋商品の入力行）のときは `hidden`。

### 3-2d. メモ欄（v0.97.0）

商品（pick）の自由記入欄。列キーは **`p_memo`**、項目は **`memo`**。並びは **`a_sales` の右・`@st` の左**
＝楽天ライバル状況の左（ユーザー指定）。

- `<textarea class="memo-in">`。一覧では `data-pickmemo="<itemId>|<pickId>"` で、`onchange`（＝欄から離れた時）に保存。
  編集行では `data-pf="memo"` なので、ほかの欄と同じ仕組みで保存に乗る。
- **`normPick` に足してある**（抜くと保存のたびに消える）。
- 高さは `height:100%` で行の高さいっぱい。既定の `pickRowH`(66px) で2行ぶん見える。
  **3行以上見せたいときは行の高さを上げる**のであって、`rows` を増やすのではない。
- 追加した商品・チェックした商品の両方に同じキーで出るので、項目名と幅は自動で共通。
- `alignStyle` は `textarea` を既に見ているので、揃えの対応は不要だった。

### 3-2c3. 仕入れ先の画像（v0.99.0）

**持ち方が変わった。`p.suppliers = [{url, img, memo}]` が正**（`memo` は v0.99.1 で追加）、`p.urlSupplier` は**その写し**
（検索・重複チェック・列表示が文字列を前提にしているため残してある）。
`normSuppliers(raw, legacy)` が旧い改行文字列からも配列を作るので、**移行処理は要らない**。
**片方だけ書き換えないこと。** 書くときは必ず `suppliers` と `urlSupplier = supUrls(suppliers)` を揃える。

- 編集中の入力欄は `data-sup`（JSON配列）に全部を控え、`value` は1件目のURLだけ。
  保存のループは `data-sup` があれば `next.suppliers` と `next.urlSupplier` の**両方**を書く。
- 画像は `fetchSupImage(row)` → `guessImage(url)`。**アリババ/1688 は og:image で拾える**
  （`guessImage` の汎用フォールバックに乗っているだけで、専用処理は入れていない）。
  URL欄から離れたとき、画像が空のときだけ自動で取る。`⟳ 画像` は空でなくても取り直す。
- **消える操作には必ず confirm を出す**（ユーザーの明示要望）。4か所:
  行の `✕`（中身があるとき）／`決定`（件数が減るとき）／`やめる`・Esc・背景（`supDirty` のとき）／
  行の `保存`（件数が減るとき）。**`supDirty` を立て忘れると「やめる」で黙って消える。**
- モーダルは決定しても**再描画しない**（打ちかけの他の欄が消えるため）。入力欄の `value` /
  `data-sup` / ボタンの文言だけ書き換える。
- **モーダルは2段組**（v1.0.0）。左 `.sup-ref`（形状参考・376px固定）／右 `.sup-right`（仕入れ先）。
  横幅は `.modal.modal-sup{max-width:1680px;width:calc(100vw - 28px)}`。
- **「＋ 行を足す」は `.sup-rows` の中、最後の行の直後**（`#supAddHere`。v1.0.2）。
  フッターには置かない（「次の行が出る場所に欲しい」というユーザー指定）。
  `renderSupRows()` が毎回描き直すので、**配線もその中でやる**（外で1回だけ貼ると消える）。
- **左の名称は「ライバルの形状画像」**（v1.0.2で「形状参考」から変更）。内部のキーは `refImage` のまま。
- **形状参考（ライバルの形状画像）は商品の `p.refImage`**（1枚だけ）。入れ方はドロップ・貼り付け・URL・ファイル選択の4通り。
  **ファイルは `shrinkImage()` で長辺900px・JPEG 0.78 に縮めてから data URL にする。**
  生のまま持つと `products.json` が数MB単位で膨らんでGitHubの保存が詰まる。**ここを外さないこと。**
  編集中の入力欄には `data-ref` で控え、保存の `[data-pf]` ループが `next.refImage` に書く。
- **並べ替えは番号の下の `.sup-mv`（↑↓）**。`supValues()` で今の配列を取り、入れ替えて `renderSupRows`。
  端では `disabled`。**画像・メモも一緒に動く**（行まるごと入れ替えているため）。
- **入力したそばから保存する**（v1.0.1）。`supCommit(now)` が `supValues()` を商品へ直接書いて
  `persistLocal()` + `markDirty(true)`。打鍵中は350msのデバウンス、確定操作（並べ替え・削除・
  URL確定・画像取得・形状参考）は `supCommit(true)` で即時。
  **`supKey`（"itemId|pickId"）が null のとき＝「＋商品」の入力行**は、まだ商品が無いので控えだけ更新する。
  入力欄の `value` / `data-sup` / `data-ref` も毎回そろえるので、**あとから行の「保存」が走っても同じ結果**になる。
  **画像の入り口は4つ（ドロップ・貼り付け・URL欄・ファイル選択）あり、どれも `supCommit(true)` を呼ぶこと。**
  v1.0.1ではURL欄とURLドロップで呼び忘れていて、形状画像だけ保存されなかった（t111で検知）。
  これに伴い「やめる＝破棄」は無くなり、フッターは `閉じる` だけ。`closeSupModal()` は
  打ちかけぶんを `supCommit(true)` してから閉じる。
- **1行の並びは 番号＋↑↓ / 画像(112px) / [URL＋↗開く ・ 画像URL＋⟳画像] / メモ / ✕**。
  `.sup-open` は `<a target="_blank">`。URLが空のときは `.off` を付けて `pointer-events:none`。
  **URL欄の `oninput` で href を追従させること**（`syncOpen`）。忘れると古いURLへ飛ぶ。
- **モーダルは `.modal.modal-sup{max-height:94vh}` ＋ `.sup-rows{flex:1;overflow:auto}`。**
  「先に一番上から一番下まで大きく出してほしい」というユーザー要望なので、
  `.sup-rows` に固定の `max-height` を戻さないこと。**セレクタは `.modal.modal-sup`**：
  `.modal{max-width:640px}` が後ろにあるので、クラス1つでは効かない。

### 3-2c2. 仕入れ先URLを複数（v0.98.0）

**持ち方は「改行区切りの1本の文字列」**。1件だけなら今までと同じ値なので、**移行処理が要らない**のが肝。
`MULTI_FIELDS`（いまは `urlSupplier` だけ）に入れた項目がこの扱いになる。

- 読み書きは `urlLines(v)`（配列へ）/ `joinUrls(list)`（1本へ）。
- **編集中は `<input>` に1件目だけを出して、残りは `data-more`（JSON配列）に控える。**
  `<input>` に改行は入らないので、この形にしてある。保存の `[data-pf]` ループは
  **`el.dataset.more != null` のときだけ** `joinUrls([value, ...safeMore(el)])` にする。
  **ここを素の `el.value.trim()` に戻すと2件目以降が消える。**
- モーダルは `#supModal`（`openSupModal` / `applySupModal`）。決定しても**再描画しない**
  （打ちかけの他の欄が消えるため）。入力欄の `value` と `data-more`、ボタンの文言だけ書き換える。
  **確定は行の「保存」を押したとき。**
- 一覧は `urlCellHtml` が2件以上なら1件目のリンク＋`.url-more`（「複数 N」）を出す。
  押すと `openUrlMenu()` が `#urlMenu` に全部をリンクで並べる（`#dupMenu` と同じ作り）。
- **`buildUrlIndex` は行ごとに数える**（`urlLines` で回す）。単一行の項目も1要素になるだけなので共通化できた。
- `＋商品` の入力行にも同じ「複数」ボタンがあり、追加時に `joinUrls` でまとめている。

### 3-2c. 仕入れ先URL（v0.94.0）

商品（pick）の3本目のURL。列キーは **`p_surl`**、項目は **`urlSupplier`**。

- 追加した商品・チェックした商品の**両方に同じキーで出る**ので、項目名と幅は自動で共通（LKに載せる必要なし）。
- **`URL_MODE_FIELDS` に入れてある**ので「文字 / URL」の切り替えと「唯一 / 他あり」の数えに自動で乗る。
- **`normPick` に足すのを忘れないこと**（白紙から作り直すので、抜けると保存のたびに消える）。
- 画像の自動取得は**しない**（`PICK_SIDES` は amazon / 楽天 の2つだけ。仕入れ先は入れない）。
- 保存時の必須チェックは今まで通り「amazonか楽天のどちらかがあること」。仕入れ先だけでは通らない。
- 幅は既定112px。**基準側のモールのURLだけ `w: 0`（自動で広い）**、もう片方と仕入れ先は細い固定幅。

### 3-3c. 選択肢をあとから足す（v0.95.0の「買付予定」）

**選択肢を足す汎用の入口は `addBuyOpt(d, v, label, color, after[], flag)`**（v1.2.0で `addBuyPlan` から一般化）。
`after` に挙げた値のうち最初に見つかったものの次へ入れる（`["plan","before"]` なら買付予定の次、無ければ買付前の次）。
`normalize()` から呼ぶ。**買い付け商品タブに出るかは色で決まる**（赤系以外・先頭以外なら自動で出る）。

`ST_DEFAULT_FIELDS` の `opts` に足すだけでは**既存ユーザーには出ない**。
選択肢は `data.labels[key]` に丸ごと保存されていて（文言も色も順番も編集できる）、
保存があるときは既定を見ないため。`normalize()` から `addBuyPlan(out)` を呼んで一度だけ差し込む。

- **`data.cols.mig.<名前>` のフラグで1回だけ**。消したい人が消したあと復活しないように。
- **既存の並びを壊さない。** `before` の次に入れ、`before` が無ければ末尾へ。
- 値が重複していれば何もしない。項目ごと消していれば触らない。
- `reconcileLabels()` は「選択肢に無い値を持つ商品を先頭に寄せる」処理なので、
  **足す方向では何も起きない**（消す方向だけ効く）。

### 3-3a. URL欄の「文字 / URL」（v0.67.0 → **v0.99.0で切替UIを廃止**）

**切替ボタン（`modeToggle` / `[data-editmode]` / `[data-rankmode]`）は削除済み。**
`it.modes[項目] === "text"` の**データと読み取りは残してある**ので、昔そうした欄は文字のまま出る。
`isTextMode()` / `normModes()` / `setUrlMode()` は残す。消すと旧データの表示が変わる。
`paintUrlMode()` は見出し横の箱を空にして、入力欄の型だけ合わせるだけの関数になった。



URL欄に覚え書きを書きたいことがあるので、欄ごとに扱いを選べる。
`it.modes[項目] === "text"`（商品は `p.modes`）でリンクをやめて素の文字で出す。

- **切り替えボタンは編集するところにだけ出す**（v0.69.0でユーザーが指定。一覧には出さない）。
  - 編集モーダル … `URL_MODE_UI` + `paintUrlMode(field)`。押すと `entry.modes` を書き換えて描き直すだけで、
    保存は今まで通り `saveRank()` の `upsert(entry)` に乗る。
  - 商品の編集行 … `urlEditCell()` が入力欄と切り替えを1組で出す。押しても再描画せず、
    入力欄の `type` と `data-pfmode` を変えるだけ（**再描画すると打ちかけの値が消える**）。
    保存時に `data-pfmode` を見て `setUrlMode()` する。
- 一覧の表示は `urlCellHtml(obj, field, cut)`。リンクにするか素の文字にするかだけを見る。
- **`normRank()` は項目を白紙から作り直すので、増やした項目は必ずここに足すこと**（`modes: normModes(...)`）。
  忘れると保存・読み込みのたびに消える。
- 文字にした欄は `buildUrlIndex()` からも外す（URLではないので重複を数えない）。
- 入力欄（表編集・商品の編集行）は文字モードなら `type="text"`、プレースホルダも「文字」に変える。

### 3-3b. URLの重複表示（v0.66.0）

`buildUrlIndex()` が `renderBody()` の頭で全URLを数えて `urlCount`（Map）に入れ、
`dupTag(url)` が「唯一 / 他あり N」の `<span class="url-dup">` を返す。URLセル3箇所で使う。

- キーは `urlKey()`。**AmazonはASIN**（`asinOf`）、それ以外は `ホスト+パス`（`www.`・末尾スラッシュ・
  クエリを落とす）。同じ商品の別表記を同一視するためで、ここを厳密なURL一致に戻すと役に立たなくなる。
- 数える対象は**巡回タブの行のURLと、その行の商品のURL**。「追加した商品」は他タブの商品の写しなので
  数えない（数えると全部が「他あり」になる）。
- **「他あり」は `<button>`（v0.96.0）。「唯一」は今まで通り `<span>`。** リンクの中には入れない。
- 出すのは表の3箇所だけ。**編集モーダルや表編集の入力欄には出さない**（ユーザーと確認済み）。

### 3-3d. 「他あり」から元の場所へ飛ぶ（v0.96.0）

`buildUrlIndex()` は件数（`urlCount`）だけでなく**場所の一覧（`urlWhere`）**も作る。
`urlKey → [{sec,itemId,pickId,field,label,sub,url}]`。

- セルは自分の居場所を `dupTag(url, self)` に渡す。**self は `"<itemId>|<pickId>"`**、
  巡回タブの行そのものは `"<itemId>|"`。`openDupMenu()` がこれで自分を一覧から外す。
  **URLセルを増やしたら self を渡し忘れないこと**（渡さないと自分も一覧に出る）。
- 飛び先を引けるよう、`tr.r-main` に `data-item`、商品行に `data-pick` を付けてある。**消さないこと。**
- `gotoPlace()` は **検索語と出所の絞り込みを外す**（絞られていると飛び先がDOMに無い）。
  商品なら `openRows.add(itemId)` してから `renderAll()`、描き終わってから `scrollIntoView`。
  見つからなければトーストを出して終わる（黙って何も起きないのが一番困るため）。
- `#dupMenu` は `#stMenu` と同じ作り（body直下の単一要素・`position:fixed`・外側クリック/Escで閉じる）。
  `renderBody()` の頭で `closeDupMenu()` している。**再描画で参照が切れるので必ず閉じる。**
- 「追加した商品」「買い付け商品」は `buildUrlIndex` の対象外（他タブの写し）なので、
  そこから押すと**写し元を含む全部**が出る。self が効くのは同じ pickId のときだけ。

### 3-4. 保存（ここが一番こわい）

- `markDirty(true)` → `scheduleAutoSave()`（4秒アイドル / 最大60秒で発火）→ `saveToGitHub(true)`
- 409（sha衝突）は取り直して再試行。連続失敗は `saveFails` で数回だけリトライ。
- **`booting` フラグが立っている間は絶対に保存しない。** 起動時は
  `loadLocal()` → `fetchRemote()` → `updatedAt` で新しい方を採用 → `booting=false`、の順。
  かつてここを踏み外して**ユーザーのデータを消した事故がある**（下記「地雷」）。
- 件数が前回より50%以上減る保存はガードで止める。
- localStorage: `kata_cfg_v1`（PAT等・端末内のみ）/ `kata_data_v2`（データの写し）/
  `kata_cols_v1`（旧列幅・移行用）/ `kata_sort_v1`（タブごとの並び順）
- **PATは絶対にリポジトリへ入れない。** localStorage だけ、送り先は `api.github.com` だけ。

### 3-5. 画像の自動取得

商品URLだけ入れれば画像を拾う。`guessImage(url, log)` が段階的に試す:

1. Amazon: AsinImage ウィジェット → 旧 `images/P/` パターン
2. 楽天: 楽天市場商品検索API（JSONP。`applicationId` + `accessKey` が設定に要る）
3. ページを取ってOG画像（`ogImages`）。Amazonは `amazonImagesFromHtml()` で
   `images/I/…` を全部集め、URL内のサイズヒントで採点して `._AC_SL1500_` に組み直す
4. microlink → CORSプロキシ（`r.jina.ai` を先頭に複数）
5. `probeImage()` で 60×60 以上あるか実際に読んで検証
6. `isJunkImage()` でAmazonの汎用ロゴや `.svg` を弾く（これを入れないとロゴで止まる）

商品追加は**先に完了させて、画像は裏で取る**（サムネは「取得中」表示 → `paintPickThumb`）。

**「＋ 商品」の画像欄は既定で入力欄を出さない**（v0.95.0）。`autoImg()` が「🔄 URLから自動取得」の札
（`.img-auto`）と、その隣に `hidden` の入力欄を置く。押すと札が消えて入力欄が出る。
**入力欄はDOMには最初から在る**ので、`val(".pick-image")` 側は一切変えていない。消さないこと。
設定画面に画像取得テスト（`runImgTest`）があり、どの段で落ちたかログが出る。ユーザーは
画像が出ないとき、このログを貼ってくる。

### 3-5b. 楽天のパンくず → ジャンル名（v0.73.0）

`fetchGenre(url, log)` が `proxyList()` の中継を順に叩き、`genreFromPage(txt)` が中身を読む。
中継は画像取得と同じものを使い回す（`r.jina.ai` はHTMLではなく**マークダウン**で返ってくるので、
HTMLパースだけにすると取りこぼす）。読む順は **JSON-LD の BreadcrumbList → HTMLのパンくず
（`[class*=readcrumb]` 等）→ h1/title**。`GENRE_DROP` で「楽天市場トップ」「ランキングトップ」を捨てる。

- **ジャンル名はモールごとに2つ**（v0.75.0）。`name` が楽天側、`nameAmazon` がAmazon側。
  一覧の列は `name` / `name2`、編集モーダルは `openRank()` が **URL欄 → そのモールの名前欄** の順に
  `#rUrlFields` へ並べ替える（`NAME_BOX`）。Amazonのパンくずは `amazonGenreFromHtml()`。
  必須チェックはどちらか片方でも入っていれば通る。
- 表示は `breadcrumbHtml()` が `>` で `<br>` に割る（`esc()` 済みなので `&gt;` で分ける）。
  行の高さで見える段数が決まる（`--name-lines` のクランプ）。
- 入れるのは **`autoGenreTab()` が真のタブ（amazon / rakuten）だけ**。楽天ライバルは店名なので対象外。
- **名前が空のときしか入れない。** ユーザーは「編集は自由」を選んだので、入力欄のロックはしていない。
  取り直しは編集モーダルの `#btnGenre`（こちらは上書きする）。
- 表編集でURLを直したときは非同期で取りにいき、**戻ってきた時点でまだ空なら**書く（`upsert`）。
- 中継は普通に失敗する（実測で `r.jina.ai` が 429 を返した）。**失敗しても何もしない**のが約束。
  ⚙️設定の画像取得テストに楽天URLを入れると `fetchGenre` のログも出る。

**必ず日本語で取る（v0.89.0）** — 中継サービスは日本語ブラウザではないので、**Amazonが英語のページを返す**。
3段構えで日本語に寄せている。

- `jaUrl(url)` … AmazonのURLを日本語版に直す。`/-/en/` を外し、ASINがあれば `/-/ja/dp/<ASIN>`、
  無ければ `/-/ja` を頭に足して、`language=ja_JP` を付ける。楽天は素通し。
- `JA_HEADERS = { "Accept-Language": "ja-JP,ja;q=0.9" }` を fetch に付ける。
  **Accept-Language はCORSの安全リストなので preflight は出ない**（他のヘッダを足すと中継が全部落ちる）。
- `looksJa(s)`（**非ASCIIが1文字でもあるか**）で判定し、英語なら採用せず次の中継へ。
  `CD・DVD` のような見た目ASCIIの分類も `・` が非ASCIIなので通る。**3本続けて英語なら打ち切る**
  （そのページは中継相手には英語でしか出てこない。粘ると一括取得が何十秒も止まる）。
- 最後まで日本語が取れなければ **英語は書き込まず `""` を返す**。表は「—」のまま残り、手で入れられる。
  ⚙️設定の取得テストのログには英語で何が取れたかを出す。

**一括取得（v0.88.0）** — ツールバーの `#btnGenreAll` → `runGenreAll()`。

- 対象は `genreAllTargets()`。**`visibleItems()`（＝検索・絞り込み後の行）× そのタブの `urlFields`** を回して、
  `GENRE_FIELDS`（`urlRakuten→name` / `urlAmazon→nameAmazon`）が**空のものだけ**返す。
  文字モードの欄（`isTextMode`）は URL ではないので外す。**入っている名前は絶対に上書きしない**
  （書く直前にも `write()` でもう一度空か見る。走っている間に手で入れられることがある）。
- **同時2本の worker（`Promise.all([worker(), worker()])`）＋1件ごとに 400ms 待つ。**
  中継は連打すると 429 を返すので、ここを上げると全滅する。**6連敗（`streak >= 6`）で自動打ち切り。**
- **止める**のはボタン再押下 → `genreAllStop = true`。走っている間はボタンが赤い進捗表示
  （`paintGenreAllBtn()`）。`renderToolbar()` は**実行中は文言を書き換えない**（`if (!genreAllBusy)`）。
- 保存は最後に1回（`persistLocal()` + `markDirty(true)` + `renderAll()`）。1件ずつ `upsert()` すると
  そのたび全描画が走って重い。
- 出すのは `autoGenreTab(view)` のタブだけ（楽天ライバルは店名なので対象外）。

### 3-6. 見出しの固定（v0.52.0）

- `.app-header` の実高さを `ResizeObserver` で測って `--head-h` に流す（`syncHeadH` / `watchHeadH`）。
  `renderAll()` / `toggleColPanel()` / `resize` でも呼んでいる。
- `.grid-tbl thead th{ position:sticky; top:var(--head-h); z-index:30 }`
- **`.tbl-wrap` は `overflow:hidden` ではなく `overflow:clip`。**
  `hidden` はスクロール枠を作ってしまい、中の `sticky` が死ぬ。ここを戻すとバグが再発する。
- `border-collapse:collapse` だと固定中に枠線が消えるので、見出しの枠は `box-shadow:inset` で描いている。
- スクロール中は `body.scrolled` が付いてヘッダーが薄くなる（130px超で付き、60px未満で外れる）。
- **入れ子の表の見出しは固定しない（v0.55.0）。** `.grid-tbl thead th` は子孫セレクタなので、
  一覧の行を開いた「チェックした商品」（`.pick-tbl-wrap > .pick-tbl`、一覧表の `<td>` の中）の
  見出しにも効いてしまう。`.pick-tbl-wrap` は `overflow:hidden`＝スクロール枠なので、そこでは
  `top:var(--head-h)` が「枠の上から186px下げる」の意味になり、見出しが商品行の上に重なって
  元の場所には空の帯だけが残る。`.pick-tbl-wrap .pick-tbl thead th{position:static}` で止めている。
  **`.grid-tbl …` の子孫セレクタを足すときは、入れ子の pick-tbl に効かないか必ず見ること。**
- **縦スクロールバーは常時表示（v0.53.0 → v0.54.0）。** `html{overflow-y:scroll;scrollbar-gutter:stable}`
  だけだと、Chromeの重ね表示スクロールバーでは中身が短いとき右に何も出ない。`html::-webkit-scrollbar`
  を定義すると場所を取る実体のあるスクロールバーになるので、スクロール不要でも帯が残る
  （`scrollbar-color` はFirefox用）。行が増減するたびに出入りすると表の幅が15px動き、商品追加の
  直後に列がずれて見えるので、ここは戻さないこと。
  検証時の注意: **Playwrightのheadlessは既定で `--hide-scrollbars` が付く。**
  `ignoreDefaultArgs:["--hide-scrollbars"]` を付けないと `innerWidth - clientWidth` が常に0になり、
  効いているのに効いていないように見える。

### 3-6b. 出所は2行（v0.86.0）

「追加した商品」の `a_src` セルは、1行目に区分バッジ（`.src-side.sd-*`）、2行目にジャンル名リンク
（`.src-name`）。折り返すので `.added-tbl .td-src{white-space:normal}`、ジャンル名は
`.src-name{-webkit-line-clamp:2}` で2段まで。**揃え設定は `.src-name` にも当てること**
（`alignStyle` のセレクタ列挙に入っている）。

### 3-7. その他

- **ロゴ（v0.90.0）** … `logo.png`（846×96、透過PNG）1枚にアイコンと文字が入っている。
  以前は `.brand-icon`（青い角丸に白抜きの文字）＋ `logo.png`（文字だけ）の2枚組だったが、
  新しいロゴに絵が含まれるので `.brand-icon` は廃止した。`favicon.png` はそのロゴの左のアイコンを
  切り出して64pxにしたもの。**差し替えるときは `src="logo.png?v=N"` の N も上げる**（キャッシュ対策）。
  表示は `.brand-logo{height:36px}`、スクロール時は `body.scrolled .brand-logo{height:26px}`。
  **バージョン（`#verLabel`）はロゴのすぐ右**（v0.96.3でヘッダー右から移動）。中身は `renderAll()` から
  `"v" + VERSION` を書き込むので、index.html に書いた値は初期表示用。両方上げること。
  ヘッダーの高さが変わると `--head-h` も変わるが `ResizeObserver` が拾うので、固定の数値は書かないこと。
- ウィンドウを2つ開ける（`btnNewWin`）。`storage` イベントで中身を同期するが、
  **モーダルを開いている／インライン編集中は割り込まない**（入力が消えないように）。
- 履歴から復元: 直近Nコミットを取って `mergeVersions()` で合成する。事故ったときの命綱。
- 画像クリックで拡大（`openLightbox`）。
- **表の下の幅調整の帯**（v1.3.0）。`widthMode` が真のとき `widthRow(cols, grp)` が `<tfoot>` を返す。
  **colgroup と同じ列数なので、何もしなくても列の真下に揃う。** 列を足しても勝手に追従する。
  - 1セルの中身は **幅の数値入力 / 左中右 / ロック**。配線は `bindWidthRow(root)`。
  - **幅は打った瞬間に `col.style.width` を直接書く**（`renderBody()` しない）。
    描き直すと入力欄からフォーカスが外れて連続して打てないため。揃えとロックは描き直してよい。
  - **ロックは `data.cols.lock[グループ]`**（列キーの配列）。`normCols` と `ensureCols` の
    初期化リストに `lock` が要る。`fitColumns()` は**ロックした列を縮小対象から外し**、
    残りの列だけで帳尻を合わせる。
  - `<tfoot>` は `position:sticky; bottom:0`。表の見出し（`thead`）の固定とは別物なので、
    `.grid-tbl thead th` のセレクタをいじるときに巻き込まないこと。
- **列の幅は見出しの右端のつまみ（`.col-resizer`）をドラッグでも変えられる**（`bindResizers`）。
  ダブルクリックで既定に戻る。**v0.97.0で見つけやすくした**：つまみを11px幅にして常時うっすら表示、
  hoverでアクセント色、ドラッグ中は `.col-wtip`（`position:fixed` の小さな札）に
  **項目名と今のpx**を出す。札は `up` で必ず `remove()` すること（消し忘れると residue が残る）。
  書き込み先の表は `<table data-grp>` から決めるので、**表を増やしたら data-grp を付けること**。
  ユーザーは「列管理を開かずに表を見ながら調整したい」と明言している。ここを列管理専用に戻さないこと。

---

### 3-8. ログ（v1.1.0）

`LOG`（最大300件の配列）＋ `logLine(tag, msg)`。画面の中だけで、保存も送信もしない。

- 拾っているのは **`toast(msg, true)` のエラー / GitHub保存の成否 / `window.onerror` / `unhandledrejection` / 起動**。
  **増やすときは `logLine` を足すだけ**。画像取得やジャンル取得の細かいログは入れていない（量が多すぎるため）。
- `logText()` が先頭に環境（バージョン・保存先・タブ・件数・画面・UA）を付けて1本の文字列にする。
  **ユーザーはこれをそのまま貼って渡してくる想定**なので、項目を減らさないこと。
- ボタンは `#btnLog`（保存の左）。横の `#logCnt` が件数。
- コピーは `navigator.clipboard`。**httpsかlocalhostでないと失敗する**ので、
  失敗時は本文を選択状態にして「Ctrl+Cで」と案内するようにしてある。

---

## 4. 触るときの地雷（実際に踏んだもの）

| 事故 | 教訓 |
|---|---|
| **データ消失**（起動時に古いlocalStorageを新しいリモートへ上書き保存した） | `booting` / `fetchRemote()` の順序を崩さない。保存まわりを触ったら必ずリロード込みでテストする |
| Pythonの一括置換スクリプトが途中の `assert` で落ち、**それより前の編集も丸ごと消えた** | 1バッチを小さく。**書き込み後に必ず `grep` で確認**する |
| `const L = () => (data.labels = normLabels(...))` が毎回新しい配列を作り、編集が反映されなかった | 「正規化して返す」関数は**同じ参照を返す**（`ensureLabels()` の形）。取得は `at()` 系ヘルパで1回だけ |
| microlinkがAmazonの汎用ロゴを返して、それを採用して止まっていた | `isJunkImage()` の除外リストを保つ。`.svg` は全部弾く |
| リファクタ後に旧名（`DEFAULT_PROXY` / `PICK_COLS`）が残り、設定モーダルが無言で開かなくなった | 名前を変えたら `grep -n` で全部潰す。`pageerror` を必ずログに出す |
| 項目編集パネルがタブ切替に追従しなかった | 表の形が変わる操作の後は `renderAll()` 側で追従させる |
| 名称が空の行にURLのホスト名（amazon.co.jp）が出ていた | 名前が2本になったので、空なら素直に「—」。`it.name || hostOf(head)` のような穴埋めは、項目が増えたときに嘘になる |
| 揃え設定が日付の帯（`.day-row`）にも効いてしまった | `alignStyle` の `rowSel` で行を絞る |
| 確認日を縦積みにしたら揃え設定が効かなくなった | `.check-cell` は `flex-direction:column`。寄せるのは `justify-content` ではなく `align-items`（`alignStyle` で別扱いにしてある） |
| 「チェックした商品」の編集行を `.pe-url2` の有無で「両モール」と判定していて、列を隠すと保存先がずれた | 入力欄には `data-pf` で書き込み先を持たせる。DOMの有無で意味を判定しない |
| 見出し固定（`.grid-tbl thead th`）が入れ子の「チェックした商品」にも効き、見出しが商品行に重なった | 一覧表の中には別の表が入る。`.grid-tbl` 配下のセレクタは `.pick-tbl` にも当たると考える |
| 買い付け商品タブの対象を買付の値の配列で決め打ちしていて、ユーザーが項目管理で自作した選択肢（「買付予定-仕入れ確定」）が出てこなかった | **ユーザーが増やせるものを、値の決め打ちで判定しない。** 「先頭以外」「赤系以外」のように**性質**で決める（`buyActiveSet()`） |
| 「追加した商品」の編集中、**出所の場所に追加日の入力欄を置いていた**。見出しは「出所」のままなので、ユーザーから「日付が入るバグ」と報告された | **編集中でも、その列の見出しが指すものを消さない。** 置き場所が無い項目は、消すのではなく**そのセルの下に小さく足す**（`srcInner` を通常時・編集中で共有し、追加日は `.src-date` として下に置いた） |
| 「閉じる」を `.btn-ghost`（枠も背景も無し）で置いていて、見つけられないと言われた | **閉じる・やめる系は枠のあるボタンにする。** 長い表は上下2か所に置く（`.pick-close` は `.pick-hdr` と `.pick-foot` の両方に出る。`data-rowclose` で配線しているので、増やしても配線は要らない） |
| 巡回タブごとにグループを分けたのに `effWidth` が `"rank"` 固定のままで、幅がどのタブでも同じだった | グループを受け取る引数は既定値まで含めて全部直す。`grep -n '"rank"'` で残りを潰す |
| 移行処理の中から `normCols()` を呼び直して無限再帰（`Maximum call stack size exceeded`） | 正規化関数の中から自分を呼ばない。必要な処理はインラインで書く |
| 項目をデータ駆動にした後、`ST_FIELDS` の参照が1つ残って `ReferenceError` | 定数を関数に変えたら `grep -n` で全部潰す。`pageerror` をログに出していれば必ず気づける |

---

## 5. これまでの流れ

最初の引き継ぎ時は v0.19.0。ユーザーの要望を1つずつ潰して重ねてきた。v0.52.0までの節目と、それ以降の全版:

- タブ構成の試行錯誤（不規則分/定期分を作って→消した）→ **amazon基準（オフェンス）/ 楽天基準（ディフェンス）/ 追加した商品** の3本に確定
- 「区分」ドロップダウンで行をタブ間移動できるように
- 商品URLだけで画像を自動取得（Amazonが鬼門。何度も直した）
- 保存ボタンを押さない自動保存 → **これで一度データを飛ばし、復元機能を追加**（v0.37.0で修正）
- 追加した商品の列を業務に合わせて改造（30日販売数 / 楽天ライバル状況 / 商品品質 / 隙あり/なし / 買付）
- ドロップダウンの文言・色・増減・並べ替えを設定画面から編集可能に
- 項目編集（項目名・幅・揃え・行の高さ）を products.json に持たせて全端末で共有
- 役割で見た目を分離（巡回リスト＝青 / 作業リスト＝赤 → v0.61.0で緑）
- v0.51.0 新しいウィンドウ + ウィンドウ間同期
- v0.52.0 表の見出しをスクロール追従
- v0.53.0 状態列の項目名を表どうしで共通化 / 縦スクロールバー常時表示
- v0.54.0 揃える先を「チェックした商品」側に修正 / スクロールバーを短い画面でも出す
- v0.55.0 N件表示で開いた表の見出しがずれる不具合を修正
- v0.56.0 列管理（表示/非表示・並び順）。amazon基準/楽天基準は共通、追加した商品は別
- v0.57.0 列管理をモーダル化。縦リスト＋チェックボックス＋順番の数字
- v0.58.0 列管理に3つの表を全部出す。非表示を表ごとに持つよう変更
- v0.59.0 チェックした商品に「追加した商品」と同じ項目を追加
- v0.60.0 ＋商品を押している間は赤い「✕ キャンセル」に変わる
- v0.61.0 追加した商品のベースカラーを赤から緑へ
- v0.62.0 ＋商品のキャンセルで「チェックした商品」ごと閉じる
- v0.63.0 項目名を表をまたいで共通化、幅・揃えは表ごとに分離
- v0.64.0 タブ名を「amazonランキング」「楽天ランキング」に変更 / 「楽天ライバル」タブを追加
- v0.65.0 楽天ライバルを専用の形に（強さ / ショップ名 / 楽天URLのみ）
- v0.66.0 URLの下に「唯一 / 他あり」の印
- v0.67.0 URL欄ごとに「文字 / URL」を選べるように
- v0.68.0 ランキング2タブの「大カテゴリ」を「カテゴリー名」に
- v0.69.0 文字/URLの切り替えを編集画面だけに（一覧からは外した）
- v0.70.0 列管理を画面下半分のパネルに（表を見ながら触れる）
- v0.71.0 確認日の「本日反映」を日付の下に（列幅 212→140px）
- v0.72.0 タブ名から（オフェンス）（ディフェンス）を外す（区分の呼び名は据え置き）
- v0.73.0 楽天URLのパンくずからジャンル名を自動で入れる
- v0.74.0 列管理を4グループに（楽天ライバルを独立）
- v0.75.0 ジャンル名を楽天/amazonの2本立てに（URL→ジャンル名の並び）
- v0.76.0 ランキング2タブのカテゴリー名を廃止 / ジャンル名を「>」で改行表示
- v0.77.0 ジャンル名が空のときにURLのホスト名（amazon.co.jp）が出ていたのを「—」に
- v0.78.0 列管理の行を ↑↓ 先頭に並べ替え、項目名の幅を15文字ぶんに固定
- v0.79.0 列管理を巡回タブごとに独立 / 区分の名称を「amazon・ランキング」の2段表記に
- v0.80.0 列管理を上のタブで1つずつ選ぶ形に（■ランキング / ■展開部分）
- v0.81.0 列管理の順番の数字を廃止、↑↓だけに
- v0.82.0 「チェックした商品」の列設定もタブごとに分ける
- v0.83.0 列管理の中に「項目管理」タブ（選択肢の文言・色）を追加
- v0.84.0 項目そのものを増やす・消せるように
- v0.85.0 赤系の項目が付いた商品は行ごと赤く（両方の表で）
- v0.86.0 追加した商品の「出所」を2行に（区分バッジ / ジャンル名）
- v0.87.0 商品の「編集」ボタンを操作列にまとめる（編集列を廃止）
- v0.88.0 ジャンル名の一括取得ボタン（空の「—」だけ、途中で止められる）
- v0.89.0 ジャンル名を必ず日本語で取る（英語は入れない）
- v0.90.0 ロゴを「商品URL巡回くん」に差し替え
- v0.91.0 ロゴを差し替え直し / zip・作業フォルダ名を `shohin-junkai` に
- v0.92.0 GitHubリポジトリ名を `shohin-junkai` に変える手順をSETUP.mdに
- v0.93.0 買付が済んだ行を薄くする処理を廃止
- v0.94.0 仕入れ先URLの列を追加 / 楽天URLを細く出し直す
- v0.94.1 リポジトリ名の表記を `shohin-junkai` に統一
- v0.95.0 「買い付け商品」タブ / 買付予定 / 画像欄を自動取得の札に
- v0.96.0 「他あり」を押すと同じURLの場所一覧が出て、そこへ飛べる
- v0.96.1 項目がぜんぶ青系なら行を青くする（赤の対）
- v0.96.2 「チェックした商品」の閉じるボタンを分かりやすく／下にも追加
- v0.96.3 バージョン表示をロゴの右へ移動
- v0.97.0 メモ欄を追加／幅のつまみを見つけやすく
- v0.98.0 仕入れ先URLを複数入れられるように
- v0.99.0 文字/URL切替を廃止／仕入れ先に画像／消えるときの確認
- v0.99.1 仕入れ先モーダル: 画像2倍・開くボタン・メモ・高さいっぱい
- v1.0.0 形状参考（左）＋仕入れ先（右）の2段組／↑↓で並べ替え
- v1.0.1 モーダルは入力したそばから保存
- v1.0.2 「＋行を足す」を行のすぐ下へ／左の名称を「ライバルの形状画像」に
- v1.1.0 ログボタン／「詳細」列からモーダルを開く／モーダル左上に商品情報
- v1.1.1 編集中に「出所」が日付の入力欄に化けていたのを修正
- v1.2.0 買付に「仕入れ確定」を追加し、買い付け商品タブにも出す
- v1.2.1 買い付け商品タブが、項目管理で足した選択肢を拾えるように
- v1.3.0 表の下に幅調整の帯（幅・揃え・ロック）
- v1.3.1 ステータス: 選択中は2行・展開時は1行で文言どおりの幅
- v1.4.0 買付済の行を緑に／「追加した商品」の地の色をスレートへ
- **v1.4.1 「買付済」タブを追加（買い付け商品からは外れる・追加した商品には残る）（最新）**

---

## 6. 宿題・未解決

1. ~~「追加した商品の最強配送」~~ / ~~「隙あり/なしを基準タブと共通に」~~ … **v0.53.0で解決。**
   コードに「最強配送」は無く、ユーザーの `data.cols.items.a_check.label` に入っていた（項目編集で
   付けた名前は products.json に入り全端末へ同期するので、コードをいくら grep しても出てこない）。
   同じフィールドなのに表ごとに別名を持てたのが原因。項目名をグループで共有＋読み込み時に
   食い違いを既定へ戻す形にした。**ユーザーのデータで見つからない文字列は data.cols / data.labels を疑う。**
2. README.md の「今後の拡張余地」に書いてある未着手ネタ:
   順位・価格の定点記録とグラフ / 楽天APIの定期自動取得 / CSV書き出し

---

## 7. ユーザーの進め方の癖（合わせると速い）

- 要望は**短文で連投**される。1メッセージに複数の要望が混ざることが多いので、拾い漏らさない。
- 「〜してほしい」は全部**実装依頼**。仕様の確認より、まず動くものを出した方が喜ばれる。
- 見た目・使い勝手への感度が高い（「ごちゃってる」「デザインで用途を分けて」など）。
  言われた通りに直すだけでなく、**役割が伝わる形**まで持っていくと通りが良い。
- 返信は日本語・簡潔に。**検証ログの実出力を貼る**と安心してもらえる。
- 毎回 zip で全ファイルを渡す（差分ではなく丸ごと）。バージョンは必ず上げる。
