# セットアップ手順

リポジトリ `kariba-shohin`（Public）+ GitHub Pages で公開する構成。
Publicなので中身は誰でも見られる。非公開にしたい情報は書かないこと。

---

## 1. ファイルを置く

既にリポジトリがある場合は、**Add file → Upload files** で今回の一式をドロップして
上書きコミットするだけでよい（同じファイル名なので置き換わる）。

置くのはフォルダの**中身**:

```
index.html
app.js
style.css
favicon.svg
README.md
SETUP.md
data/products.json
```

---

## 2. GitHub Pages を有効にする

1. リポジトリの **Settings** → 左メニュー **Pages**
2. **Build and deployment**
   - Source: **Deploy from a branch**
   - Branch: **main** / フォルダ **/ (root)**
3. **Save**（初回は1〜2分かかる）

```
https://kaiyoshida0318.github.io/kariba-shohin/
```

---

## 3. Personal Access Token を作る

アプリから `data/products.json` に書き込むために必要。

1. https://github.com/settings/personal-access-tokens/new
2. 入力する
   - **Token name**: `kariba-shohin`
   - **Expiration**: 1年など
   - **Repository access**: **Only select repositories** → `kariba-shohin`
   - **Repository permissions** → **Contents** を **Read and write**
     （`Metadata: Read-only` が自動で付くのはそのまま。他はNo access）
3. **Generate token** → 表示された `github_pat_…` をその場でコピー
   （画面を離れると二度と見られない）

> ⚠️ トークンは絶対にリポジトリに入れないこと。
> アプリはブラウザのlocalStorageにだけ保存し、送信先は `api.github.com` のみ。

---

## 4. アプリ側の設定

1. Pages のURLを開く
2. 右上 **⚙️ 設定**
   - オーナー: `kaiyoshida0318`
   - リポジトリ: `kariba-shohin`
   - ブランチ: `main`
   - Personal Access Token: コピーしたもの
3. **⤓ GitHubから読み込む** →「読み込み完了」が出れば疎通OK
4. **保存**

---

## 5. 商品画像の自動取得（任意）

「チェックした商品」に商品URLを入れると画像を自動で拾う。Amazonは設定なしで動く。

**楽天も自動にしたい場合**

1. https://webservice.rakuten.co.jp/app/list でアプリを新規登録（無料）
2. **アプリID** と **アクセスキー** をコピー
3. アプリの右上 **⚙️ 設定** → 「商品画像の自動取得」に貼って **保存**

**Amazonの取得率を上げたい場合**

AmazonアソシエイトのトラッキングID（`yourname-22` の形）を持っていれば、⚙️設定 の
「Amazonアソシエイト タグ」に入れる。ASINから商品画像を引く公式ウィジェットが確実に通るようになる。
持っていなくても動くが、商品によっては画像が返らない。

**それ以外のサイト（Yahoo / メルカリ / 1688 など）**

中継サービス経由でページの `og:image` を拾う。既定の中継先が入っているのでそのままでよい。
別の中継先を使うなら `{url}` を含む形で入力する（例 `https://example.com/fetch?u={url}`）。
中継を使いたくないときは `-` だけ入れると、AmazonとRakuten以外は自動取得しなくなる。

> 中継サービスには商品URLだけが渡る。トークンなどは送られない。

---

## 6. 動作確認

1. **＋ 追加** → 型番に `TEST-001`、URLを1本入れて **保存**
2. 右上が `● 未保存` になる
3. **💾 保存**（`Cmd/Ctrl + S` でも可）→「GitHubに保存しました」
4. GitHubの `data/products.json` に `TEST-001` が入っていれば成功
5. 確認できたら削除 → もう一度 GitHubに保存

サンプル（型番1件・楽天2件・Amazon1件）も同じ手順で消せる。

---

## ⚠️ アプリを更新するとき（いちばん大事）

zipを展開してGitHubへアップロードするときは、**`data/` フォルダを絶対に上げないこと。**
`data/products.json` が集めた商品そのもので、上書きすると**その日のぶんが消える。**

> 2026-12-24 に実際に起きた。渡していたzipに古い `data/products.json` が入っていて、
> アップロードのたびに 41件 → 15件 に戻っていた。
> そのあとアプリが自動保存で書き戻すので一見直るが、
> **別の端末が古い内容を持っていると、そちらで上書きされて消える。**

### 安全なアップロードの手順

1. アップロードするのは **`index.html` / `app.js` / `style.css` / `logo.png` / `favicon.png` と `*.md` だけ**
2. `data/` は触らない（zipにもう入っていない。v1.15.3以降）
3. 上げたあと、アプリを開いて **⤓ GitHubから読み込む** → 件数が合っているか見る

万一上書きしてしまったら、GitHubの **Commits** から1つ前の
`Update data/products.json (N items)` を開いて復元できる（履歴は残っている）。

---

## 付録: リポジトリ名を変えたとき（`shohin-junkai` → `kariba-shohin`）

名前を変えるのは **GitHubのリポジトリの Settings** です。アプリ側では変えられません。
中身を作り直す必要はなく、コミット履歴もそのまま引き継がれます。

> ⚠️ **旧名でもアクセスできてしまうので注意。** GitHubはリネーム後も旧名からの転送を残すため、
> `shohin-junkai` で clone も API も通ってしまう（同じコミットが返る）。
> 「旧名で動いた＝まだリネームしていない」ではない。**今の名前は Settings → General で確かめること。**

### 1. GitHubで名前を変える

`https://github.com/kaiyoshida0318/shohin-junkai` を開く
→ 上のタブの **Settings** → **General**（最初に開く画面）
→ いちばん上の **Repository name** の欄を `kariba-shohin` に書き替える
→ 右の **Rename** ボタン

### 2. 公開URLが変わる。ブックマークを取り直す

```
旧: https://kaiyoshida0318.github.io/shohin-junkai/
新: https://kaiyoshida0318.github.io/kariba-shohin/
```

GitHubは旧リポジトリの**ページ**（github.com/…）へのアクセスは新しい方へ転送してくれるが、
**Pagesの公開URLの転送はあてにしない**。新しいURLを開き直す。
Pages自体の設定（Deploy from a branch / main / root）は引き継がれるので触らなくてよい。

### 3. アプリの保存先を直す

アプリの **⚙️設定 → 💾保存先 → リポジトリ** を `kariba-shohin` に直して保存。
そのあと **⤓ GitHubから読み込む** で「読み込み完了」が出れば疎通OK。

> 設定はブラウザごと（localStorage）に入っているので、**使っている端末・ブラウザすべてで直すこと。**
> 直し忘れた端末は、旧名への転送で**読み書きできてしまう**ぶん、気付きにくい。

### 4. PATは基本そのままで動く

fine-grained tokenの対象リポジトリはリポジトリ名ではなく内部IDで紐づいているため、
リネームしても選択が外れない。
もし 404 が出るようなら https://github.com/settings/personal-access-tokens で
該当トークンの **Repository access** を開き、新しい名前で選び直す。

### 5. PCにgit cloneしてある場合だけ

```bash
git remote set-url origin https://github.com/kaiyoshida0318/kariba-shohin.git
```

Web上でアップロードしているだけなら不要。

> 旧名 `shohin-junkai` は**空いた状態になる**。同じ名前で新しいリポジトリを作ると
> GitHubの転送が効かなくなるので、しばらく作らないでおくのが無難。

---

## つまずいたとき

| 症状 | 原因と対処 |
|---|---|
| 保存失敗: 404 | オーナー/リポジトリ名のtypo、またはPATの対象リポジトリにこれが入っていない。**リポジトリ名を変えた直後**なら⚙️設定を直す（上の付録） |
| 保存失敗: 403 | PATの **Contents** が Read and write になっていない |
| 保存失敗: 401 | PATが失効 or 貼り間違い。作り直して入れ直す |
| 保存失敗: 409 | 別端末から先に保存された。**⤓ 読み込む** で最新を取ってからやり直す |
| Pagesが404 | 有効化直後は1〜2分待つ。`index.html` がリポジトリ直下にあるかも確認 |
| 保存したのに画面が古い | Pagesのキャッシュ。リロード or **⤓ 読み込む** |

---

## 運用メモ

- 保存は自動（変更の数秒後）。手動の **💾 保存** / `Cmd/Ctrl + S` も使える
- 複数端末で使うなら **開いたら ⤓ 読み込み** から始める。編集中に他端末が保存していた場合は自動でやり直すが、開きっぱなしのタブは古いままなので注意
- `data/products.json` の履歴はGitに残るので、間違えて消しても過去コミットから戻せる

### 過去の状態に戻す手順

1. GitHubで `data/products.json` を開き、右上の **History**
2. 戻したい時点のコミットを開く → ファイル右上の **⋯** → **View file**
3. **Raw** の中身を全部コピー
4. 現在の `data/products.json` を開いて ✏️ で編集 → 全選択して貼り替え → **Commit changes**
5. アプリを開いて ⚙️設定 → **⤓ GitHubから読み込む**
