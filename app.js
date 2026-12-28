/* =========================================================
   狩り場商品くん / app.js
   型番商品・楽天ランキング・AmazonランキングのURL置き場
   データ: data/products.json（GitHub Contents API で読み書き）
   ========================================================= */

const VERSION   = "1.22.0";
const DATA_PATH = "data/products.json";
const LS_CFG    = "kata_cfg_v1";
const LS_DATA   = "kata_data_v2";
const LS_COLS   = "kata_cols_v1";
const LS_SORT   = "kata_sort_v1";

/* ---------- URL列（タブごとに本数と並びが変わる） ---------- */
const URL_COLS = {
  urlAmazon:  { key: "amzurl", label: "amazonランキングURL", w: 230, cls: "c-url", field: "urlAmazon"  },
  urlRakuten: { key: "rakurl", label: "楽天ランキングURL",   w: 230, cls: "c-url", field: "urlRakuten" },
  url:        { key: "url",    label: "URL",                 w: 240, cls: "c-url", field: "url"        },
};
/* ---------- 「追加した商品」ビューの列 ---------- */
const ADDED_STATIC = [
  { key: "a_src",   label: "出所",            w: 190, cls: "td-src"   },
  { key: "p_aimg",  label: "amazon画像",      w: 74,  cls: "td-img"   },
  { key: "p_rimg",  label: "楽天画像",        w: 74,  cls: "td-img"   },
  { key: "a_title", label: "商品名",          w: 230, cls: "td-title" },
  { key: "p_aurl",  label: "amazonライURL",   w: 0,   cls: "td-url"   },   // v1.18.4 改名（長いので「ライ」）
  { key: "a_arank", label: "amazonランキング", w: 160, cls: "td-rank"  },   // v1.12.0 元の一覧から
  { key: "p_rurl",  label: "楽天ライURL",     w: 112, cls: "td-url"   },   // v0.94.0 細く / v1.18.4 改名
  { key: "a_rrank", label: "楽天ランキング",   w: 160, cls: "td-rank"  },   // v1.12.0 元の一覧から / v1.18.4 で p_rurl と名前が被らないよう戻した
  /* 下の段に「複数」と「ラクマート」が並ぶので、これより細くはできない（v1.13.3） */
  { key: "p_surl",  label: "仕入れ先URL",     w: 150, min: 142, cls: "td-url"   },   // v0.94.0 追加 / v1.11.0 ラクマートの札
  { key: "a_sales", label: "30日販売数",      w: 106, cls: "td-sales" },
  { key: "p_memo",  label: "メモ",            w: 200, cls: "td-memo"  },   // v0.97.0
  { key: "@st" },                                   // ここに項目のぶんが入る
  { key: "p_ourl",  label: "ラクマートURL",   w: 170, cls: "td-ourl"  },   // v1.8.0 / v1.14.3 改名
  /* v1.13.2: 詳細列は廃止して、操作列に［モーダル］［保存］［✕］をまとめた */
  /* min を付けた列は、画面に合わせた自動縮小の対象にしない（v1.13.2）。
     狭いときはボタンが2段に折り返すので、これくらいあれば足りる */
  { key: "a_act",   label: "操作",            w: 150, min: 76, cls: "td-acts"  },
];
/* 注文URLは、発注に入ったあとの2タブ（買付予定-仕入れ確定／買付済）だけに出す。
   列の設定（幅・並び）は4タブ共通なので、出す／出さないはここで決める（v1.8.0 / v1.12.3）。 */
const isDoneSec  = (key) => SEC(key)?.buyOnly === "done";
const hasOrderCol = (key) => ["last", "done", "arrived", "dumped"].includes(SEC(key)?.buyOnly);
/* 注文番号を打ち込むのは「買付予定-仕入れ確定」と「買付済」の2タブ（v1.22.0）。
   ここだけ欄を1つ添える。打って欄から離れればボタンになる。
   到着分・到着後破棄分は、もう打つ場所ではないのでボタンだけ。 */
const canEditOrder = (key) => ["last", "done"].includes(SEC(key)?.buyOnly);
const ADDED_COLS_OF = (secKey) =>
  ADDED_STATIC
    .filter((c) => c.key !== "p_ourl" || hasOrderCol(secKey))
    .flatMap((c) => (c.key === "@st" ? stCols("added") : [c]));
const isAdded = (key) => SEC(key)?.kind === "added";

/* ---------- 一覧表の列（そのタブのURL列を挟み込む） ---------- */
function rankDefs(key) {
  const urls = urlFieldsOf(key).map((f) => URL_COLS[f]);
  const sided = Boolean(SEC(key)?.side);
  const omit = SEC(key)?.omit || [];
  return [
    { key: "ord", label: "並び", w: 68, cls: "c-ord" },
    ...(sided ? [{ key: "side", label: "区分", w: 118, cls: "c-side" }] : []),
    { key: "img",   label: "画像",       w: 66,  cls: "c-img"   },
    { key: "cat",   label: SEC(key)?.catLabel || "大カテゴリ", w: 116, cls: "c-cat", sort: "category" },
    { key: "name",  label: SEC(key)?.nameLabel || "ジャンル名", w: 240, cls: "c-name", sort: "name" },
    ...(urlFieldsOf(key).includes("urlAmazon")
      ? [{ key: "name2", label: "amazonジャンル名", w: 200, cls: "c-name", sort: "nameAmazon" }] : []),
    ...urls,
    { key: "note",  label: "確認内容",   w: 0,   cls: "c-note"  },   // 0 = 自動（残り幅を吸収）
    { key: "check", label: "確認日",     w: 140, cls: "c-check", sort: "checkedAt" },
    { key: "cnt",   label: "商品",       w: 86,  cls: "c-cnt",   sort: "picks"     },
    { key: "addp",  label: "商品追加",   w: 96,  cls: "c-addp"  },
    { key: "act",   label: "操作",       w: 76,  cls: "c-act"   },
  ].filter((c) => !omit.includes(c.key));
}
/* 大カテゴリを決まった選択肢から選ぶタブ（楽天ライバルの「強さ」）*/
const catList = (key) => (SEC(key)?.cats || []).map((o) => ({
  v: String(o.v ?? ""), label: o.label || "(未設定)",
  cls: "sw-" + (SWATCH_OK(o.color) ? o.color : "gray"),
}));

/* ---------- 列管理（並び順と表示/非表示） ----------
   並び順は data.cols.order[グループ]、非表示は data.cols.hide[グループ] に入る。
   グループは3つ。amazon基準と楽天基準は列キーが同じなので、そのまま共通の設定になる。
     rank  … amazon基準 / 楽天基準の一覧表（共通）
     added … 追加した商品の表
     pick  … 一覧の行を開いた「チェックした商品」の表 */
/* 巡回タブは1つずつ独立。added / pick はそれぞれの表 */
const ROAM_KEYS = ["amazon", "rakuten", "rivals"];                 // 巡回タブ
const COL_GROUPS = [...ROAM_KEYS, "added", ...ROAM_KEYS.map((k) => "pick_" + k)];
const colGroupOf = (key) => (isAdded(key) ? "added" : key);
/* 行を開いた「チェックした商品」も、どのタブの中かで分ける */
const pickGroupOf = (key) => "pick_" + (isAdded(key) ? "amazon" : key);
function arrangeCols(defs, group, secKey) {
  const ord = ensureCols().order?.[group];
  let out = defs.slice();
  if (Array.isArray(ord) && ord.length) {
    const r = new Map(ord.map((k, i) => [k, i]));
    /* 保存された並びに無い列（あとから足した列）は、定義上の「ひとつ前の列」のすぐ右に入れる。
       末尾送りにすると、新しい列が「操作」より右に出てしまう（v0.94.0で修正） */
    let last = -1, sub = 0;
    out = out
      .map((c) => {
        if (r.has(c.key)) { last = r.get(c.key); sub = 0; return { c, n: last * 1000 }; }
        sub += 1;
        return { c, n: last * 1000 + sub };
      })
      .sort((a, b) => a.n - b.n)
      .map((x) => x.c);
  }
  /* URL列だけは、そのタブの基準側を必ず先に置く（並びは2タブ共通なので、ここで入れ替える） */
  if (secKey && !isAdded(secKey) && !group.startsWith("pick")) {
    const want = urlFieldsOf(secKey).map((f) => URL_COLS[f]?.key).filter(Boolean);
    const at = out.map((c, i) => (want.includes(c.key) ? i : -1)).filter((i) => i >= 0);
    if (at.length === 2 && out[at[0]].key !== want[0]) {
      const t = out[at[0]]; out[at[0]] = out[at[1]]; out[at[1]] = t;
    }
  }
  return out;
}
/* 非表示はグループごとに持つ。同じ列キーが「追加した商品」と「チェックした商品」の
   両方に出る（p_aimg 等）ので、キーだけで持つと片方を隠すともう片方も消えてしまう。
   項目名と幅はキー単位のまま（どの表でも同じ名前・同じ幅にしたいので）。 */
const hideSet = (grp) => (ensureCols().hide[grp] ||= []);
const colOff = (key, grp) => hideSet(grp).includes(key);
/* 表示する列だけ。全部消すことはできない（最後の1列は残す） */
const shownCols = (list, grp) => { const v = list.filter((c) => !colOff(c.key, grp)); return v.length ? v : list; };
/* 非表示も含む全部（列管理モーダル用） */
const allColsOf = (key) => (isAdded(key)
  ? arrangeCols(ADDED_COLS_OF(key), "added")
  : arrangeCols(rankDefs(key), colGroupOf(key), key));
const colsOf    = (key) => shownCols(allColsOf(key), colGroupOf(key));
/* そのタブで使うURL項目と並び順 */
const urlFieldsOf = (key) => SEC(key)?.urlFields || ["url"];
/* 行の代表URL（名称のリンク先） */
const mainUrl = (it, key) => urlFieldsOf(key).map((f) => it[f]).find(Boolean) || "";

/* ---------- チェックした商品の表の列 ---------- */
/* 商品の Amazon側 / 楽天側 */
const PICK_SIDES = [
  { k: "amazon",  url: "urlAmazon",  img: "imageAmazon",  label: "amazon", imgCol: "p_aimg", urlCol: "p_aurl",
    urlLabel: "amazonライURL" },   // v1.18.4 改名
  /* 商品側の楽天URLは、その商品そのもののページ（v1.11.0 / v1.14.3） */
  { k: "rakuten", url: "urlRakuten", img: "imageRakuten", label: "楽天",   imgCol: "p_rimg", urlCol: "p_rurl",
    urlLabel: "楽天ライURL" },   // v1.18.4 改名
];
const PSIDE = (k) => PICK_SIDES.find((x) => x.k === k) || PICK_SIDES[0];
/* そのタブが扱うモール。URL欄の並びで決める（楽天が先なら楽天基準）。決められなければ Amazon 側 */
const sideKeyOf = (sectionKey) => (urlFieldsOf(sectionKey)[0] === "urlRakuten" ? "rakuten" : "amazon");

/* チェックした商品の列。「追加した商品」と同じ項目を一通り持つ（出所だけはその行そのものなので無い）。
   画像とURLは、そのタブの基準側のモールを先に置く。要らない列は ▦列管理 で隠す。 */
function pickDefs(sectionKey) {
  const sd = PSIDE(sideKeyOf(sectionKey));
  const od = PSIDE(sd.k === "amazon" ? "rakuten" : "amazon");
  return [
    { key: "p_date",  label: "追加日",              w: 104, cls: "td-date"  },
    { key: "p_title", label: "商品名",              w: 260, cls: "td-title" },
    { key: sd.imgCol, label: `${sd.label}画像`,     w: 76,  cls: "td-img"   },
    { key: sd.urlCol, label: sd.urlLabel || `${sd.label}URL`, w: 0, cls: "td-url" },   // 0 = 自動（基準側は広く）
    { key: od.imgCol, label: `${od.label}画像`,     w: 76,  cls: "td-img"   },
    { key: od.urlCol, label: od.urlLabel || `${od.label}URL`, w: 112, cls: "td-url" },   // v0.94.0 細く
    { key: "p_surl",  label: "仕入れ先URL",         w: 150, cls: "td-url"   },   // v0.94.0 追加 / v1.11.0 広く
    { key: "a_sales", label: "30日販売数",          w: 106, cls: "td-sales" },
    { key: "p_memo",  label: "メモ",                w: 200, cls: "td-memo"  },   // v0.97.0
    ...stCols("pick"),
    { key: "p_detail", label: "詳細",               w: 86,  cls: "td-detail" },   // v1.1.0
    { key: "p_act",   label: "操作",                w: 116, cls: "td-acts"  },
  ];
}
/* ドロップダウン項目の列。項目管理で足したぶんもここに出る */
const ST_COL_W = { rival: 130, quality: 104, check: 108, buy: 96 };
const stCols = (where) => stFields().map((f) => ({
  key: fieldCol(f.key, where), label: f.title, w: ST_COL_W[f.key] || 112,
  cls: (ST_COL_W[f.key] || 112) > 110 ? "td-rival" : "td-st", field: f.key,
}));
const allPickColsOf = (key) => arrangeCols(pickDefs(key), pickGroupOf(key), key);
const pickColsOf    = (key) => shownCols(allPickColsOf(key), pickGroupOf(key));

let colW = {};                 // 旧localStorage（移行にだけ使う）
const ROW_H_DEF  = 96;
const PROW_H_DEF = 66;
const ALIGNS = [
  { v: "left",   label: "左",   mark: "⇤" },
  { v: "center", label: "中央", mark: "⇔" },
  { v: "right",  label: "右",   mark: "⇥" },
];
/* 列の設定は data.cols にまとめる（端末をまたいで同じ見た目になる） */
function ensureCols() {
  const c = data.cols;
  if (!c || typeof c !== "object") data.cols = { rowH: ROW_H_DEF, pickRowH: PROW_H_DEF };
  const d = data.cols;
  for (const k of ["labels", "layout", "order", "hide", "lock", "mig"]) {
    if (!d[k] || typeof d[k] !== "object") d[k] = {};
  }
  return d;
}
const rowH  = () => ensureCols().rowH || ROW_H_DEF;
const pRowH = () => ensureCols().pickRowH || PROW_H_DEF;

/* ---------- 項目名は「意味」で共通、幅と揃えは表ごと ----------
   同じものを指す列は、表が違ってもキーが違うことがある（商品名 = a_title / p_title）。
   lk（label key）が同じ列は1つの項目名を共有する。data.cols.labels[lk] に入る。
   幅・揃えは表ごとに変えたいので data.cols.layout[グループ][列キー] に入る。 */
const LK = {
  a_title: "title",  p_title: "title",
  a_edit:  "edit",   p_edit:  "edit",
  a_act:   "acts",   p_act:   "acts",
  a_check: "st_check", p_check: "st_check",
  a_buy:   "st_buy",   p_buy:   "st_buy",
};
const lkOf = (key) => LK[key] || key;
const colLabelOf = (key) => ensureCols().labels[lkOf(key)] || "";
/* 同じ列でもタブによって指すものが違う。楽天ライバルの楽天URLはショップのURL（v1.10.0）。
   ユーザーが項目管理で付けた名前（colLabelOf）があれば、そちらが優先。 */
const colLabel = (c, secKey = view) => colLabelOf(c.key)
  || (c.key === "name" ? SEC(secKey)?.nameLabel : null)
  || SEC(secKey)?.urlLabels?.[c.field]
  || c.label;
const layoutOf = (grp) => (ensureCols().layout[grp] ||= {});
const colBox   = (grp, key) => layoutOf(grp)[key] || {};
const colAlign = (c, grp) => colBox(grp, c.key).align || "";
function normCols(raw) {
  const out = {
    rowH: Number(raw?.rowH) >= 40 ? Math.min(600, Number(raw.rowH)) : ROW_H_DEF,
    pickRowH: Number(raw?.pickRowH) >= 30 ? Math.min(600, Number(raw.pickRowH)) : PROW_H_DEF,
    labels: {}, layout: {}, order: {}, hide: {}, lock: {},
    mig: { ...(raw?.mig && typeof raw.mig === "object" ? raw.mig : {}) },
  };
  const name = (v) => String(v).slice(0, 24);
  for (const [k, v] of Object.entries(raw?.labels || {})) if (v) out.labels[k] = name(v);

  for (const g of COL_GROUPS) {
    out.layout[g] = {};
    for (const [k, v] of Object.entries(raw?.layout?.[g] || {})) {
      if (!v || typeof v !== "object") continue;
      const o = {};
      if (Number(v.w) >= 40) o.w = Math.min(1600, Math.round(Number(v.w)));
      if (ALIGNS.some((a) => a.v === v.align)) o.align = v.align;
      if (Object.keys(o).length) out.layout[g][k] = o;
    }
    const arr = raw?.order?.[g];
    if (Array.isArray(arr)) {
      const keys = arr.filter((k) => typeof k === "string" && k).slice(0, 80);
      if (keys.length) out.order[g] = [...new Set(keys)];
    }
    const hid = raw?.hide?.[g];
    out.hide[g] = Array.isArray(hid)
      ? [...new Set(hid.filter((k) => typeof k === "string" && k).slice(0, 80))] : [];
    const lk = raw?.lock?.[g];
    out.lock[g] = Array.isArray(lk)
      ? [...new Set(lk.filter((k) => typeof k === "string" && k).slice(0, 80))] : [];
  }

  /* v0.78.0以前は巡回タブが1つの "rank" 設定を共有していた。初回だけ各タブへ写して見た目を保つ */
  /* v0.81.0以前は「チェックした商品」も1つの "pick" 設定を共有していた */
  const oldPick = { order: raw?.order?.pick, hide: raw?.hide?.pick, layout: raw?.layout?.pick };
  for (const g of ROAM_KEYS.map((k) => "pick_" + k)) {
    if (!raw?.order?.[g] && Array.isArray(oldPick.order) && oldPick.order.length) out.order[g] = [...oldPick.order];
    if (!raw?.hide?.[g] && Array.isArray(oldPick.hide) && oldPick.hide.length) out.hide[g] = [...oldPick.hide];
    if (!raw?.layout?.[g] && oldPick.layout && Object.keys(oldPick.layout).length) {
      for (const [k, v] of Object.entries(oldPick.layout)) {
        if (!v || typeof v !== "object") continue;
        const o = {};
        if (Number(v.w) >= 40) o.w = Math.min(1600, Math.round(Number(v.w)));
        if (ALIGNS.some((a) => a.v === v.align)) o.align = v.align;
        if (Object.keys(o).length) out.layout[g][k] = o;
      }
    }
  }

  const oldRank = { order: raw?.order?.rank, hide: raw?.hide?.rank, layout: raw?.layout?.rank };
  for (const g of ROAM_KEYS) {
    if (!raw?.order?.[g] && Array.isArray(oldRank.order) && oldRank.order.length) out.order[g] = [...oldRank.order];
    if (!raw?.hide?.[g] && Array.isArray(oldRank.hide) && oldRank.hide.length) out.hide[g] = [...oldRank.hide];
    if (!raw?.layout?.[g] && oldRank.layout && Object.keys(oldRank.layout).length) {
      for (const [k, v] of Object.entries(oldRank.layout)) {
        if (!v || typeof v !== "object") continue;
        const o = {};
        if (Number(v.w) >= 40) o.w = Math.min(1600, Math.round(Number(v.w)));
        if (ALIGNS.some((a) => a.v === v.align)) o.align = v.align;
        if (Object.keys(o).length) out.layout[g][k] = o;
      }
    }
  }

  /* v0.62.0以前は items[列] に {label,w,align,off} をキー単位で持っていた。
     項目名は lk ごとにまとめ、幅・揃えはその列を持つ表すべてに配る。 */
  for (const [k, v] of Object.entries(raw?.items || {})) {
    if (!v || typeof v !== "object") continue;
    if (v.label && !out.labels[lkOf(k)]) out.labels[lkOf(k)] = name(v.label);
    for (const g of COL_GROUPS) {
      const o = out.layout[g][k] || {};
      if (Number(v.w) >= 40 && o.w == null) o.w = Math.min(1600, Math.round(Number(v.w)));
      if (ALIGNS.some((a) => a.v === v.align) && !o.align) o.align = v.align;
      if (Object.keys(o).length) out.layout[g][k] = o;
      if (v.off && !out.hide[g].includes(k)) out.hide[g].push(k);   // v0.57.0以前の非表示
    }
  }
  /* v0.94.0: 仕入れ先URLを足したタイミングで、隠されていた「楽天URL」を一度だけ出し直す。
     （ユーザーの指示で両方を細い列として並べるため。以後また隠せば、その指定は残る） */
  if (!out.mig.surl) {
    for (const g of COL_GROUPS) out.hide[g] = out.hide[g].filter((k) => k !== "p_rurl");
    out.mig.surl = true;
  }
  /* v1.13.1: 商品側（追加した商品・買付予定・仕入れ確定・買付済）から「30日販売数」を一度だけ隠す。
     列そのものは残してあるので、「↔ 幅調整」の下に出る「隠している列」から戻せる。
     一覧タブの中の「チェックした商品」は、拾うときに書く欄なのでそのまま。 */
  if (!out.mig.hideSales) {
    if (!out.hide.added.includes("a_sales")) out.hide.added.push("a_sales");
    out.mig.hideSales = true;
  }
  /* v1.17.0: 商品側から「amazonランキング」「楽天ライURL」の列を一度だけ隠す。
     ランキングURLは基本情報の窓（各商品URLの下）で見られるので、表では商品URLだけでよい。
     列そのものは残してあるので、「↔ 幅調整」の下の「隠している列」から戻せる。 */
  if (!out.mig.hideRank) {
    for (const k of ["a_arank", "a_rrank"]) {
      if (!out.hide.added.includes(k)) out.hide.added.push(k);
    }
    out.mig.hideRank = true;
  }
  /* v1.17.1: 楽天ライバルの「チェックした商品」から、使っていない4列を一度だけ隠す。
     ライバル店を見ているときは楽天側しか見ないので、amazon画像・amazonURL・
     仕入れ先URL・30日販売数は出番がない。
     消したのではなく隠しただけなので、「↔ 幅調整」の下の「隠している列」から戻せる。 */
  if (!out.mig.hideRivalCols) {
    const g = "pick_rivals";
    out.hide[g] = out.hide[g] || [];
    for (const k of ["p_aimg", "p_aurl", "p_surl", "a_sales"]) {
      if (!out.hide[g].includes(k)) out.hide[g].push(k);
    }
    out.mig.hideRivalCols = true;
  }
  /* v1.18.2: ランキング2タブの「チェックした商品」からも、使っていない列を一度だけ隠す。
     拾う時点では仕入れ先はまだ決まっていないし、amazonランキングを見ているときに
     楽天の商品URLを打つこともない。
     列そのものは残してあるので、「↔ 幅調整」の下の「隠している列」から戻せる。 */
  if (!out.mig.hideKaribaCols) {
    const add = (g, keys) => {
      out.hide[g] = out.hide[g] || [];
      for (const k of keys) if (!out.hide[g].includes(k)) out.hide[g].push(k);
    };
    add("pick_amazon",  ["p_rurl", "p_surl"]);   // 楽天商品URL・仕入れ先URL
    add("pick_rakuten", ["p_surl"]);             // 仕入れ先URL
    out.mig.hideKaribaCols = true;
  }
  return out;
}

/* ---------- セクション定義 ---------- */
const SECTIONS = [
  { key: "amazon",   icon: "📊", label: "amazonランキング", nameLabel: "楽天ジャンル名",
    accent: "#206acf", tint: "#eef4fd", role: "巡回リスト",
    desc: "Amazon側を起点に、決まったランキングを見て回る場所。気になった商品は各行の「＋ 商品」から拾う。",
    defSort: "checkedAt", urlFields: ["urlAmazon", "urlRakuten"], side: "offense",
    rakuWeekly: true,                       // 楽天ランキングURLは週間に寄せる（v1.10.0）
    omit: ["cat"],                          // カテゴリー名は使わない
    search: "ジャンル名・URLで検索…", add: "＋ 追加",
    emptyTtl: "まだ登録がありません",
    emptySub: "amazonランキングで見るジャンルを登録しておくと、AmazonとURLの対になる楽天ページを一発で開けます。" },
  { key: "rakuten",  icon: "🏆", label: "楽天ランキング",   nameLabel: "楽天ジャンル名",
    accent: "#206acf", tint: "#eef4fd", role: "巡回リスト",
    desc: "楽天側を起点に、決まったランキングを見て回る場所。気になった商品は各行の「＋ 商品」から拾う。",
    defSort: "checkedAt", urlFields: ["urlRakuten", "urlAmazon"], side: "defense",
    rakuWeekly: true,                       // 同上
    omit: ["cat"],                          // カテゴリー名は使わない
    search: "ジャンル名・URLで検索…", add: "＋ 追加",
    emptyTtl: "まだ登録がありません",
    emptySub: "楽天ランキングで見るジャンルを登録しておくと、楽天とURLの対になるAmazonページを一発で開けます。" },
  { key: "rivals",   icon: "🥊", label: "楽天ライバル", nameLabel: "ショップ名",
    accent: "#206acf", tint: "#eef4fd", role: "巡回リスト",
    desc: "楽天のライバル店を見て回る場所。強さで仕分けて、気になった商品は各行の「＋ 商品」から拾う。",
    defSort: "checkedAt", urlFields: ["urlRakuten"], side: "rival",
    urlLabels: { urlRakuten: "楽天ショップURL" },   // ここはランキングではなく店のURL（v1.10.0）
    catLabel: "強さ",                       // 大カテゴリの代わり
    unit: "ショップ",                        // 帯の数え方
    cats: [                                 // 選択肢。値がそのまま category に入る
      { v: "",     label: "未設定", color: "gray"  },
      { v: "弱小", label: "弱小",   color: "blue"  },
      { v: "中堅", label: "中堅",   color: "amber" },
      { v: "競合", label: "競合",   color: "red"   },
    ],
    omit: ["note"],                         // 確認内容は使わない
    search: "ショップ名・URLで検索…", add: "＋ 追加",
    emptyTtl: "まだ登録がありません",
    emptySub: "見て回るライバル店を登録しておくと、強さごとに並べて巡回できます。" },
  /* 「＋ 商品追加」で直に足した商品の置き場（v1.16.0）。
     商品は必ずどこかの行にぶら下がる作りなので、狩り場を通さずに足したぶんの受け皿がいる。
     hidden:true でタブには出さない。出所の絞り込みには「直接追加」として出る。 */
  { key: "direct",   icon: "✍", label: "直接追加", nameLabel: "置き場",
    accent: "#6b7280", tint: "#f3f4f6", role: "置き場", hidden: true,
    desc: "狩り場を通さずに直接足した商品の置き場。",
    defSort: "checkedAt", urlFields: [], side: "",
    omit: ["cat", "note"],
    search: "商品名・URLで検索…", add: "＋ 追加",
    emptyTtl: "まだありません", emptySub: "" },
  { key: "products", icon: "📦", label: "対応前", nameLabel: "商品名",
    accent: "#4a5568", tint: "#eef1f6", role: "作業リスト",   // v1.4.0: 緑は「買付済の行」に譲った
    desc: "まだ色のついていない商品だけ。上から順に見て、色が付いたらこのタブから外れる。",
    kind: "added", defSort: "addedAt", urlFields: ["url"],
    toneOnly: "",                               // v1.14.2: 色なし（白）の行だけ
    search: "商品名・URL・出所で検索…", add: "＋ 商品を追加",
    emptyTtl: "対応前の商品はありません",
    emptySub: "ランキング／ライバルの各行にある「＋ 商品」から追加すると、ここに追加日ごとに並びます。" },
  { key: "buylist", icon: "🛒", label: "買付予定", nameLabel: "商品名",
    accent: "#b26a00", tint: "#fdf1e0", role: "買付リスト",
    desc: "買付が動き出して、まだ終わっていない商品の場所。終わったら「買付済」タブへ移る。",
    kind: "added", buyOnly: "active",   // ← 進行中（買付前・赤系・買付済 を除く）だけ出す
    defSort: "addedAt", urlFields: ["url"],
    search: "商品名・URL・出所で検索…", add: "＋ 商品を追加",
    emptyTtl: "まだ1件もありません",
    emptySub: "「追加した商品」で買付を『買付前』から動かすと、ここに並びます（買付不可・スキップは除く）。" },
  { key: "laststage", icon: "📝", label: "仕入れ確定", nameLabel: "商品名",
    accent: "#0e7490", tint: "#e9f4f8", role: "確定リスト",
    desc: "買付の最後の段階にある商品。ここを通ってから「買付済」へ進む。",
    kind: "added", buyOnly: "last",
    defSort: "addedAt", urlFields: ["url"],
    search: "商品名・URL・出所で検索…", add: "＋ 商品を追加",
    emptyTtl: "まだ1件もありません",
    emptySub: "買付をいちばん最後の段階（既定では「買付予定-仕入れ確定」）にすると、ここに並びます。" },
  { key: "bought", icon: "✅", label: "買付済", nameLabel: "商品名",
    accent: "#1f7a52", tint: "#eef3f1", role: "完了リスト",
    desc: "買付を終えた商品の置き場所。買付予定タブからはここへ移る（追加した商品には履歴として残る）。",
    kind: "added", buyOnly: "done",     // ← 買付が緑（買付済）の商品だけ
    defSort: "addedAt", urlFields: ["url"],
    search: "商品名・URL・出所で検索…", add: "＋ 商品を追加",
    emptyTtl: "まだ1件もありません",
    emptySub: "買付を『買付済』にすると、買付予定タブからこちらへ移ります。" },
  { key: "arrived", icon: "📬", label: "到着分", nameLabel: "商品名",
    accent: "#0f766e", tint: "#eaf4f2", role: "到着リスト",
    desc: "買い付けたものが手元に届いた段階。買付済の次。",
    kind: "added", buyOnly: "arrived",   // ← 緑のうち、買付済の次にあるもの
    defSort: "addedAt", urlFields: ["url"],
    search: "商品名・URL・出所で検索…", add: "＋ 商品を追加",
    emptyTtl: "まだ1件もありません",
    emptySub: "買付を『到着分』にすると、買付済タブからこちらへ移ります。" },
  { key: "dumped", icon: "🗑", label: "到着後破棄分", nameLabel: "商品名",
    accent: "#6b7280", tint: "#f0f1f3", role: "破棄リスト",
    desc: "届いたあとに捨てたもの。買付としてはここで終わり。",
    kind: "added", buyOnly: "dumped",   // ← 緑より後ろの、緑でない段階（v1.18.5）
    defSort: "addedAt", urlFields: ["url"],
    search: "商品名・URL・出所で検索…", add: "＋ 商品を追加",
    emptyTtl: "まだ1件もありません",
    emptySub: "買付を『到着後破棄分』にすると、到着分タブからこちらへ移ります。" },
  { key: "dropped", icon: "⛔", label: "撤回分", nameLabel: "商品名",
    accent: "#b4232a", tint: "#fdecea", role: "撤回リスト",
    desc: "最後まで進まずに、途中でダメになった商品。赤が付いたものがここに集まる。",
    kind: "added", toneOnly: "ng",      // ← 赤系が1つでも付いた行（v1.21.0）
    defSort: "addedAt", urlFields: ["url"],
    search: "商品名・URL・出所で検索…", add: "＋ 商品を追加",
    emptyTtl: "まだ1件もありません",
    emptySub: "買付不可・スキップなど、赤系の状態にすると、ここに並びます。" },
  { key: "allpicks", icon: "🗂", label: "全体", nameLabel: "商品名",
    accent: "#5b6472", tint: "#eff1f4", role: "全体",
    desc: "これまでに拾った商品を全部。色のついたものも、買付が済んだものも、ここに残る。",
    kind: "added", defSort: "addedAt", urlFields: ["url"],
    divider: true,                              // v1.14.2: この左に区切り線を引く
    search: "商品名・URL・出所で検索…", add: "＋ 商品を追加",
    emptyTtl: "まだ1件もありません",
    emptySub: "ランキング／ライバルの各行にある「＋ 商品」から追加すると、ここに並びます。" },
];
const SEC = (k) => SECTIONS.find((s) => s.key === k);
/* タブとして出すセクション（v1.16.0）。直接追加の置き場だけは裏に置く */
const NAV_SECTIONS = () => SECTIONS.filter((s) => !s.hidden);

/* 「＋ 商品追加」の受け皿。無ければその場で1つ作る（v1.16.0） */
const DIRECT_SEC = "direct";
const DIRECT_ID  = "itm_direct";
function directItem() {
  const arr = itemsOf(DIRECT_SEC);
  let it = arr.find((x) => x.id === DIRECT_ID) || arr[0];
  if (!it) { it = normRank({ id: DIRECT_ID, name: "直接追加", picks: [] }); arr.push(it); }
  return it;
}

/* 区分（オフェンス / ディフェンス / ライバル）。どれを選ぶかでタブそのものが決まる */
const SIDES = [
  { v: "offense", label: "amazon\nランキング", cls: "sd-off", sec: "amazon"  },
  { v: "defense", label: "楽天\nランキング",   cls: "sd-def", sec: "rakuten" },
  { v: "rival",   label: "楽天\nライバル",     cls: "sd-riv", sec: "rivals"  },
];
const SIDE = (v) => SIDES.find((o) => o.v === v) || SIDES[0];
const sideSecOf = (v) => SIDE(v).sec;
const sideOptions = (v) =>
  SIDES.map((o) => `<option value="${o.v}"${o.v === v ? " selected" : ""}>${o.label}</option>`).join("");

/* ---------- 商品行のドロップダウン ----------
   値（v）は保存済みのデータが参照するので変えない。表示名と色だけ設定で変えられる。 */
const SWATCHES = [
  { c: "gray",   label: "グレー" },
  { c: "blue",   label: "青"     },
  { c: "green",  label: "緑"     },
  { c: "amber",  label: "黄"     },
  { c: "red",    label: "赤"     },
  { c: "purple", label: "紫"     },
  { c: "teal",   label: "青緑"   },
  { c: "pink",   label: "ピンク" },
];
const SWATCH_OK = (c) => SWATCHES.some((x) => x.c === c);

/* 商品行のドロップダウン項目。既定の4つ。ユーザーは列管理の「項目管理」で増減できる */
const ST_DEFAULT_FIELDS = [
  { key: "rival", title: "楽天ライバル状況", cols: ["a_rival"], opts: [
    { v: "",      label: "未調査",       color: "gray"  },
    { v: "few",   label: "少数",         color: "blue"  },
    { v: "some",  label: "そこそこいる", color: "amber" },
    { v: "heavy", label: "激戦",         color: "red"   },
  ] },
  { key: "quality", title: "商品品質", cols: ["a_qual"], opts: [
    { v: "",     label: "未調査",  color: "gray"  },
    { v: "low",  label: "4.0以下", color: "amber" },
    { v: "high", label: "4.0以上", color: "green" },
  ] },
  { key: "check", title: "隙あり/なし", cols: ["a_check", "p_check"], opts: [
    { v: "before", label: "未判定", color: "gray"  },
    { v: "after",  label: "隙あり", color: "green" },
    { v: "skip",   label: "隙なし", color: "red"   },
  ] },
  { key: "buy", title: "買付", cols: ["a_buy", "p_buy"], opts: [
    { v: "before", label: "買付前",   color: "gray"   },
    { v: "plan",   label: "買付予定",   color: "blue"  },   // v0.95.0
    { v: "fixed",  label: "仕入れ確定", color: "teal"  },   // v1.2.0
    { v: "done",   label: "買付済",     color: "green" },
    { v: "skip",   label: "スキップ", color: "purple" },
  ] },
];
/* 仕入れ先1件ごとの状態（v1.20.0）。
   商品の項目（買付・商品品質…）とは別立てにしてある。表の列にはならず、
   仕入れ先の行の中にだけ出る。中身（文言・色・増減）は🏷項目管理でいじれる。
   ここも値の決め打ちはしない。色と並び順だけで扱う。 */
const SUP_ST_KEY = "supst";
const SUP_ST_FIELD = { key: SUP_ST_KEY, title: "仕入れ先の状態", opts: [
  { v: "",      label: "選択前",   color: "gray" },
  { v: "fixed", label: "買付確定", color: "blue" },
  { v: "skip",  label: "スキップ", color: "red"  },
] };
const ST_DEFAULT = (key) =>
  ST_DEFAULT_FIELDS.find((f) => f.key === key) || (key === SUP_ST_KEY ? SUP_ST_FIELD : null);
/* 🏷項目管理と data.labels が面倒を見る項目ぜんぶ（商品の項目＋仕入れ先の状態） */
const ALL_ST_FIELDS = () => [...stFields(), SUP_ST_FIELD];

/* ---------- 項目そのものの増減（data.fields） ----------
   既定の4つは列キーが決まっている（既存の設定を壊さないため）。
   増やした項目は added / pick どちらの表でも `st_<key>` を使う。 */
const FIELD_COLS = {
  rival:   { added: "a_rival", pick: "a_rival" },
  quality: { added: "a_qual",  pick: "a_qual"  },
  check:   { added: "a_check", pick: "p_check" },
  buy:     { added: "a_buy",   pick: "p_buy"   },
};
const fieldCol = (key, where) => FIELD_COLS[key]?.[where] || ("st_" + key);
/* 商品に値をどこへ持つか。既定の4つは今まで通り直下、増やしたぶんは st の中 */
const BUILTIN_VAL = { check: "check", buy: "buy", rival: "rival", quality: "quality" };
const pickVal = (p, key) => String((BUILTIN_VAL[key] ? p?.[BUILTIN_VAL[key]] : p?.st?.[key]) ?? "");
function setPickVal(p, key, v) {
  if (BUILTIN_VAL[key]) p[BUILTIN_VAL[key]] = v;
  else (p.st ||= {})[key] = v;
}
function ensureFields() {
  if (!Array.isArray(data.fields) || !data.fields.length) {
    data.fields = ST_DEFAULT_FIELDS.map((f) => ({ key: f.key, title: f.title }));
  }
  return data.fields;
}
const stFields = () => ensureFields();
const ST_DEF = (key) => ensureFields().find((f) => f.key === key) || ST_DEFAULT(key);
const hasField = (key) => ensureFields().some((f) => f.key === key);
const newFieldKey = () => "f_" + Math.random().toString(36).slice(2, 7);

/* 見出しは「列管理」で付けた項目名に合わせる（両方の表で同じ lk なので名前は共通） */
function stTitle(key) {
  const f = ST_DEF(key);
  return colLabelOf(fieldCol(key, "added")) || f?.title || "項目";
}
const newOptVal = () => "o_" + Math.random().toString(36).slice(2, 8);

/* 設定（data.labels）を反映した選択肢を返す */
const NEW_FIELD_OPTS = [
  { v: "", label: "未設定", color: "gray" },
  { v: "ok", label: "○", color: "green" },
  { v: "ng", label: "×", color: "red" },
];
function stList(key) {
  const saved = data?.labels?.[key];
  const src = Array.isArray(saved) && saved.length ? saved : (ST_DEFAULT(key)?.opts || NEW_FIELD_OPTS);
  return src.map((o) => ({
    v: String(o.v ?? ""),
    label: o.label || "(未設定)",
    color: SWATCH_OK(o.color) ? o.color : "gray",
    cls: "sw-" + (SWATCH_OK(o.color) ? o.color : "gray"),
  }));
}
const stCls = (list, v) => (list.find((o) => o.v === v) || list[0]).cls;
const stOptions = (list, v) =>
  list.map((o) => `<option value="${esc(o.v)}"${o.v === v ? " selected" : ""}>${esc(o.label)}</option>`).join("");
const stFirst = (key) => stList(key)[0].v;

/* 旧「確認」のまま保存されている場合だけ、新しい既定（隙あり/なし）へ差し替える */
const LEGACY_CHECK = ["確認前", "確認後", "スキップ"];
function upgradeLabels(labels) {
  const c = labels.check;
  if (Array.isArray(c) && c.length === 3 && c.every((o, i) => o.label === LEGACY_CHECK[i])) {
    labels.check = ST_DEFAULT("check").opts.map((o) => ({ ...o }));
  }
  return labels;
}

/* 既にきちんとした形なら作り直さない（同じ配列を返し続ける） */
function ensureLabels() {
  const ok = data.labels && ALL_ST_FIELDS().every((f) =>
    Array.isArray(data.labels[f.key]) && data.labels[f.key].length);
  if (!ok) data.labels = normLabels(data.labels, ALL_ST_FIELDS());
  return data.labels;
}

/* 保存用に整える。項目の増減・並べ替えができるので中身は自由 */
function normLabels(raw, fields) {
  const out = {};
  /* 仕入れ先の状態（v1.20.0）は data.fields に入っていないので、ここで必ず足す。
     足し忘れると、保存して読み直した瞬間に既定へ戻ってしまう。 */
  for (const f of [...(fields || ST_DEFAULT_FIELDS), SUP_ST_FIELD]) {
    const def = ST_DEFAULT(f.key)?.opts || NEW_FIELD_OPTS;
    const saved = Array.isArray(raw?.[f.key]) ? raw[f.key] : null;
    const src = saved && saved.length ? saved : def;
    const list = src
      .filter((o) => o && typeof o === "object")
      .map((o) => ({
        v: String(o.v ?? ""),
        label: String(o.label || "").slice(0, 24) || "(未設定)",
        color: SWATCH_OK(o.color) ? o.color : "gray",
      }))
      .filter((o, i, a) => a.findIndex((x) => x.v === o.v) === i);   // 値の重複は落とす
    out[f.key] = list.length ? list : def.map((o) => ({ ...o }));
  }
  return out;
}

/* ---------- 色つきドロップダウン ----------
   <select> は展開したときの各行の色をブラウザに任せるしかないので、自前で描く。 */
/* 選択中の表示だけ、最初の「-」のうしろで必ず改行する（v1.9.0）。
   「買付予定-仕入れ確定」「ライバル0-amaは良い」のような長い名前が、
   列を広げないと読めなかったため。中身（data.labels）は触らない。
   展開した一覧は今までどおり1行（#stMenu button は nowrap）。 */
function twoLine(label) {
  const t = String(label || "");
  if (t.includes("\n")) return t;                 // 区分のように、もともと2段のものはそのまま
  const i = t.search(/[-－‐―ー]/);
  if (i <= 0 || i >= t.length - 1) return t;      // 先頭・末尾のハイフンでは折らない
  return t.slice(0, i + 1) + "\n" + t.slice(i + 1);
}

function stButton(list, v, attrs, extraCls) {
  const cur = list.find((o) => o.v === v) || list[0];
  return `<button type="button" class="st-sel ${cur.cls}${extraCls ? " " + extraCls : ""}" ${attrs}
    title="${esc(cur.label)}"><span class="st-lb">${esc(twoLine(cur.label))}</span><span class="st-ar">▾</span></button>`;
}

let stMenuClose = null;
function closeStMenu() {
  if (stMenuClose) { stMenuClose(); stMenuClose = null; }
}
function openStMenu(btn, list, value, onPick) {
  closeStMenu();
  const box = $("stMenu");
  box.innerHTML = list.map((o) =>
    `<button type="button" class="${o.cls}${o.v === value ? " on" : ""}" data-v="${esc(o.v)}">${esc(o.label)}</button>`).join("");
  /* 区分（amazon / ランキング）だけは2段のまま。ほかの項目は1行で出す */
  box.classList.toggle("for-side", btn.classList.contains("side-sel"));
  box.style.minWidth = "";                 // ボタン幅には合わせない（v1.3.1）
  box.hidden = false;

  const r = btn.getBoundingClientRect();
  const h = box.offsetHeight;
  const w = box.offsetWidth;               // 文言が収まる幅
  const below = window.innerHeight - r.bottom;
  box.style.top  = (below >= h + 8 || r.top < h + 8 ? r.bottom + 4 : r.top - h - 4) + "px";
  box.style.left = Math.max(6, Math.min(window.innerWidth - w - 6, r.left)) + "px";
  btn.classList.add("st-open");

  box.querySelectorAll("button").forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); closeStMenu(); onPick(b.dataset.v); };
  });

  const away = (e) => { if (!box.contains(e.target) && e.target !== btn) closeStMenu(); };
  const esc2 = (e) => { if (e.key === "Escape") closeStMenu(); };
  setTimeout(() => document.addEventListener("mousedown", away), 0);
  document.addEventListener("keydown", esc2);
  window.addEventListener("scroll", closeStMenu, true);
  window.addEventListener("resize", closeStMenu);

  stMenuClose = () => {
    box.hidden = true;
    btn.classList.remove("st-open");
    document.removeEventListener("mousedown", away);
    document.removeEventListener("keydown", esc2);
    window.removeEventListener("scroll", closeStMenu, true);
    window.removeEventListener("resize", closeStMenu);
  };
}

const STALE_DAYS = 14;   // 最終確認からこの日数を超えたら色を付ける

/* ---------- 状態 ---------- */
let cfg   = { owner: "", repo: "", branch: "main", pat: "",
              rakutenAppId: "", rakutenAccessKey: "", imgProxy: "", amazonTag: "", autoSave: true };
let data  = emptyData();
let sha   = null;
let dirty = false;
let entry = null;
let isNew = false;

let view = SECTIONS[0].key;
let tableEdit = false;   // 表からの直接編集モード
const editPicks = new Set();   // インライン編集中の商品行 "itemId|pickId"
const openRows  = new Set();   // 商品欄を開いている行
const addRows   = new Set();   // 入力行（新規追加）を出している行
const DIRECT_TAB = "products"; // 「＋ 商品追加」を出すタブ（v1.16.0）
const imgBusy   = new Set();   // 画像を裏で取得中の商品行 "itemId|pickId"
const pinned    = new Map();   // このセッションで新しく登録した行 id → 連番（大きいほど新しい）
let   pinSeq    = 0;
const filters = Object.fromEntries(SECTIONS.map((s) =>
  [s.key, { q: "", cat: "*", sort: s.defSort || "checkedAt", dir: "desc" }]));
const F = () => filters[view];

/* ---------- 小物 ---------- */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => "itm_" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const nowIso = () => new Date().toISOString();
const ymd = (iso) => (iso || "").slice(0, 10);
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
function daysSince(ymdStr) {
  if (!ymdStr) return null;
  const diff = (new Date(today()) - new Date(ymdStr)) / 86400000;
  return Number.isFinite(diff) ? Math.round(diff) : null;
}
/* ---------- 動いた跡を控えておく（v1.1.0） ----------
   何かおかしいときに、そのまま貼って渡せるように。画面の中だけ・最大300件。 */
const LOG = [];
function logLine(tag, msg) {
  const t = new Date();
  LOG.push({ t: t.toTimeString().slice(0, 8), tag, msg: String(msg).slice(0, 400) });
  if (LOG.length > 300) LOG.shift();
  const n = $("logCnt");
  if (n) n.textContent = LOG.length;
}
function logText() {
  const head = [
    `狩り場商品くん v${VERSION}`,
    `日時: ${new Date().toLocaleString("ja-JP")}`,
    `保存先: ${cfg.owner || "(未設定)"}/${cfg.repo || "(未設定)"} @ ${cfg.branch || "-"}  トークン:${cfg.pat ? "あり" : "なし"}`,
    `タブ: ${view}  未保存:${dirty ? "あり" : "なし"}`,
    `件数: ${SECTIONS.filter((x) => !isAdded(x.key)).map((x) => `${x.label}=${itemsOf(x.key).length}`).join(" / ")} / 商品=${allPicks().length}`,
    `データ: ${dataKB()}KB（うち埋め込み画像 ${imgKB()}KB / ${imgCount()}枚）`,
    (() => {                                    // 端末の控えの使われ方（v1.16.5）
      const u = lsUsage();
      const mine = u.rows.filter((r) => r.mine).reduce((t, r) => t + r.kb, 0);
      return `端末の控え: 合計 ${u.totalKB}KB（このツール ${mine}KB / 同じGitHub Pagesの別ページ ${u.totalKB - mine}KB）` +
        (u.rows.length ? "\n  内訳: " + u.rows.slice(0, 6)
          .map((r) => `${r.key}${r.mine ? "" : "（別ページ）"}=${r.kb}KB`).join(" / ") : "");
    })(),
    `画面: ${window.innerWidth}x${window.innerHeight}  ${navigator.userAgent}`,
    "────────────────────────────",
  ].join("\n");
  const body = LOG.length
    ? LOG.map((x) => `${x.t}  [${x.tag}] ${x.msg}`).join("\n")
    : "（記録なし）";
  return head + "\n" + body;
}
function openLog() {
  $("logBody").textContent = logText();
  $("logModal").hidden = false;
  $("logBody").scrollTop = $("logBody").scrollHeight;
}

function toast(msg, isErr) {
  if (isErr) logLine("エラー", msg);
  const t = $("toast");
  t.textContent = msg;
  t.className = "toast" + (isErr ? " err" : "");
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.hidden = true; }, 2600);
}
function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}
/* 表示用にURLを読みやすく：%エンコードを戻し、http(s)://www. を落とし、長すぎれば中略 */
function prettyUrl(url, max = 80) {
  let s = String(url || "");
  try { s = decodeURIComponent(s); } catch { /* 壊れたエンコードはそのまま */ }
  s = s.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");
  if (s.length > max) s = s.slice(0, max - 26) + " … " + s.slice(-22);
  return s;
}

/* =========================================================
   商品URLからメイン画像を推測（Amazonのみ）
   Amazonの商品ページ本体はCORSで読めないが、URL内のASINから
   画像配信の固定パターンを組み立てられる。候補を順に読み込んで
   実際に絵が返ってきたものを採用する。
   ========================================================= */
function asinOf(url) {
  const m = String(url || "").match(/\/(?:dp|gp\/product|gp\/aw\/d|product)\/([A-Z0-9]{10})/i);
  return m ? m[1].toUpperCase() : "";
}
const isAmazonUrl = (url) => /(^|\.)amazon\.(co\.jp|com)/i.test((() => {
  try { return new URL(url).hostname; } catch { return ""; }
})());

/* AmazonのURLは長い。ASINだけの短い形に直しておくと中継サービスが通りやすい */
function canonicalUrl(url) {
  const asin = asinOf(url);
  if (!asin) return url;
  let host = "www.amazon.co.jp";
  try { host = new URL(url).hostname; } catch { /* noop */ }
  return `https://${host}/dp/${asin}`;
}

const isRakutenUrl = (url) => {
  try { return /(^|\.)rakuten\.co\.jp$/i.test(new URL(url).hostname); } catch { return false; }
};
/* ---------- URL欄を「URL」で扱うか「文字」で扱うか ----------
   楽天/AmazonのURL欄には、URLではなく覚え書きを書きたいことがある。
   modes[項目] === "text" のときはリンクにせず、そのまま文字として出す。 */
const URL_MODE_FIELDS = ["url", "urlAmazon", "urlRakuten", "urlSupplier"];
const normModes = (m) => {
  const out = {};
  for (const f of URL_MODE_FIELDS) if (m?.[f] === "text") out[f] = "text";
  return out;
};
const isTextMode = (o, field) => o?.modes?.[field] === "text";
function setUrlMode(o, field, mode) {
  o.modes = o.modes || {};
  if (mode === "text") o.modes[field] = "text"; else delete o.modes[field];
}
/* ---------- 仕入れ先URLは複数入れられる（v0.98.0） ----------
   保存のしかたは「改行区切りの1本の文字列」。1件だけなら今までと同じ見た目・同じ値なので、
   既存のデータをそのまま読める（移行処理が要らない）。 */
const MULTI_FIELDS = new Set(["urlSupplier"]);
const urlLines = (v) => String(v || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
const joinUrls = (list) => list.map((x) => String(x || "").trim()).filter(Boolean).join("\n");

/* 仕入れ先は URL と画像の対で持つ（v0.99.0）。
   p.suppliers = [{url, img}] が正。p.urlSupplier は検索・重複チェック・列表示のための写し。 */
function normSuppliers(raw, legacy) {
  const src = Array.isArray(raw) ? raw : urlLines(legacy);
  return src
    .map((o) => (typeof o === "string"
      ? { url: o.trim(), img: "", memo: "", st: "" }
      : { url: String(o?.url || "").trim(), img: String(o?.img || "").trim(),
          memo: String(o?.memo || "").slice(0, 500),
          st: String(o?.st ?? "").slice(0, 24) }))        // v1.20.0 この仕入れ先の状態
    .filter((o) => o.url)
    .slice(0, 30)
    .sort(bySupSt);                                   // v1.20.1 決めたものを上へ
}
/* 仕入れ先の並び（v1.20.1）。
   「いい状態」（青・緑）を上、見送り（赤・ピンク）を下、それ以外（選択前など）は真ん中。
   ここも値の決め打ちはしない。🏷項目管理で色を変えれば、そのとおりに並び替わる。
   同じ段の中では、今の並び（↑↓で入れ替えたぶん）をそのまま保つ。 */
function supRank(st) {
  const o = stList(SUP_ST_KEY).find((x) => x.v === (st ?? ""));
  if (!o) return 1;
  if (NG_COLORS.has(o.color)) return 2;                              // 見送りは下
  if (OK_COLORS.has(o.color) || DONE_COLORS.has(o.color)) return 0;  // 決めたものは上
  return 1;
}
/* Array#sort は安定なので、同じ段のものは今の順のまま */
const bySupSt = (a, b) => supRank(a.st) - supRank(b.st);
const supList = (p) => normSuppliers(p?.suppliers, p?.urlSupplier);
/* 一覧に出す1件＝並べ替えたあとの先頭。「開く」もここへ飛ぶ */
const supMain = (p) => supList(p)[0] || null;
const supUrls = (list) => joinUrls(list.map((o) => o.url));

/* ---------- 1つの欄に複数のURLを持つ（v1.17.0） ----------
   仕入れ先と同じ考え方だが、こちらは「1件目＝今までの欄」をそのまま残すのが肝心。
   urlAmazon / urlRakuten / orderUrl は画像取得・重複チェック・注文のまとまり判定など
   あちこちから読まれているので、**代表の1件はこれまでどおりの場所に置く**。
   2件目以降だけを別の配列に持つ。 */
const MORE_OF = {
  urlAmazon:  "amazonMore",
  urlRakuten: "rakutenMore",
  orderUrl:   "orderMore",
  /* v1.19.0: 画像も1枚目を今までの欄に置いて、2枚目以降をここに溜める。
     表の小さい絵・形状画像の引き継ぎは1枚目を見るので、今までの作りは何も変わらない。 */
  imageAmazon:  "imageAmazonMore",
  imageRakuten: "imageRakutenMore",
};
/* 画像は1枚が重いので、URLより少なめで止める（1枚目＋9枚） */
const IMG_FIELDS = new Set(["imageAmazon", "imageRakuten"]);
const MORE_MAX = (field) => (IMG_FIELDS.has(field) ? 9 : 19);
const hasMore = (field) => Object.prototype.hasOwnProperty.call(MORE_OF, field);
/* その欄に入っている全部（1件目＋2件目以降） */
function urlListOf(p, field) {
  const more = hasMore(field) ? (p?.[MORE_OF[field]] || []) : [];
  return [p?.[field] || "", ...more].map((x) => String(x || "").trim()).filter(Boolean);
}
/* 全部を書き戻す。先頭が今までの欄、残りが配列 */
function setUrlList(p, field, arr) {
  const clean = [];
  for (const x of (arr || []).map((y) => String(y || "").trim())) {
    if (x && !clean.includes(x)) clean.push(x);           // 同じURLは1つにまとめる
  }
  p[field] = clean[0] || "";
  if (hasMore(field)) p[MORE_OF[field]] = clean.slice(1, MORE_MAX(field) + 1);
}
const moreCount = (p, field) => urlListOf(p, field).length;
/* 窓の中はフル表記、表の列は短く（v1.18.4）。
   表は横幅が要るので「ライ」、窓は読みやすさ優先で「ライバル」。
   項目管理で名前を付け直していれば、そちらが優先される。 */
const URL_FULL = { urlAmazon: "amazonライバルURL", urlRakuten: "楽天ライバルURL" };
const urlFullLabel = (f) => colLabelOf(f === "urlAmazon" ? "p_aurl" : "p_rurl") || URL_FULL[f];
const URL_TITLE = { urlAmazon: "amazonライURL", urlRakuten: "楽天ライURL", orderUrl: "ラクマート" };
/* 窓に出すための並び。＋で足した直後の空行も残す（urlListOf は空を落とすので別にする） */
function urlRowsOf(p, field) {
  const more = hasMore(field) ? (p?.[MORE_OF[field]] || []) : [];
  return [p?.[field] || "", ...more];
}

/* URL / 文字 の切り替え（右端の小さなボタン） */
/* v0.99.0: 「文字 / URL」の切り替えボタンは廃止した（modeToggle を削除）。
   保存済みの modes は読むときだけ効くので、昔そうしていた欄は文字のまま出る。 */
/* 編集中のURL欄（入力＋文字/URLの切り替え）。切り替えは入力値を消さずにその場で効く */
function urlEditCell(o, field, label, key = "") {
  const t = isTextMode(o, field);                       // 旧データが文字扱いのときだけ効く（切替UIは廃止）
  const multi = MULTI_FIELDS.has(field);
  const list  = multi ? supList(o) : [];
  const shown = multi ? (list[0]?.url || "") : (o[field] || "");
  /* 入力欄の下に、開くリンクと札（唯一／他あり／ラクマート）を残す（v1.13.2）。
     行をいつでも打てるようにしたぶん、ここが消えてしまわないように。 */
  /* 並べ方（v1.13.3）
       1段目: ［入力欄］［↗ そのページを開く］
       2段目: 左＝［複数 N］（仕入れ先だけ）  右＝［ラクマート ↗］か［唯一／他あり］ */
  const open = shown
    ? `<a class="url-go" href="${esc(shown)}" target="_blank" rel="noopener noreferrer"
         title="${esc(shown)}" tabindex="-1">↗</a>`
    : "";
  const sub = urlSubHtml(field, shown, list, key, o);
  return `<td class="td-url"><div class="url-cell">
    <input class="input-sm pe-url url-main" type="${t ? "text" : "url"}" data-pf="${field}"
           data-ph="${esc(label)}" value="${esc(shown)}" placeholder="${esc(label)}"
           ${multi ? `data-sup="${esc(JSON.stringify(list))}" data-ref="${esc(o.refImage || "")}"` : ""}>
    ${open}
  </div>${sub}</td>`;
}

/* ---------- 商品側のURL列は「押して開くボタン」（v1.17.2） ----------
   狩り場のほうで打ったURLを見るだけの場所なので、入力欄は置かない。
   打ち替えは基本情報の窓でする。amazonのURLは長くて読めないので連番、
   楽天は最後のスラッシュ以降（商品コード）が分かりやすいのでそれを出す。 */
function urlTail(u) {
  try {
    const seg = new URL(u).pathname.split("/").filter(Boolean);
    return seg[seg.length - 1] || "";
  } catch { return ""; }
}
function urlChipCell(p, field) {
  const all = urlListOf(p, field);
  if (!all.length) return `<td class="td-url"><span class="dash">—</span></td>`;
  const chips = all.map((u, i) => {
    const tail = field === "urlRakuten" ? urlTail(u) : "";
    const lb = tail || `URL${i + 1}`;
    return `<a class="url-chip" href="${esc(u)}" target="_blank" rel="noopener noreferrer"
       data-full="${esc(u)}" title="${esc(u)}">${esc(lb)}<span class="url-chip-go">↗</span></a>`;
  }).join("");
  return `<td class="td-url"><div class="url-chips">${chips}</div></td>`;
}

/* ---------- URLを全部見せる吹き出し（v1.14.3） ----------
   列が狭くてURLの頭しか見えないので、ポインタを当てたら下に大きく出す。
   読むだけ。押したり選んだりは入力欄のほうでする。 */
let urlTipTimer = null;
function hideUrlTip() {
  clearTimeout(urlTipTimer); urlTipTimer = null;
  const el = $("urlTip"); if (el) el.hidden = true;
}
function showUrlTip(el) {
  const box = $("urlTip"); if (!box) return;
  const v = (el.dataset.full || el.value || el.textContent || "").trim();
  if (!v) return hideUrlTip();
  box.textContent = v;
  box.hidden = false;
  const r = el.getBoundingClientRect();
  const w = box.offsetWidth, h = box.offsetHeight;
  let left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
  let top  = r.bottom + 6;
  if (top + h > window.innerHeight - 8) top = r.top - h - 6;     // 下が足りなければ上に
  top = Math.max(8, Math.min(top, window.innerHeight - h - 8));  // それでも必ず画面の中へ
  box.style.left = left + "px";
  box.style.top  = top  + "px";
}
function bindUrlTips(root) {
  root.querySelectorAll("input.url-main, input.ourl-in, a.url-chip").forEach((el) => {
    el.addEventListener("mouseenter", () => {
      clearTimeout(urlTipTimer);
      urlTipTimer = setTimeout(() => showUrlTip(el), 220);   // すこし待つ。通り過ぎただけでは出さない
    });
    el.addEventListener("mouseleave", hideUrlTip);
    el.addEventListener("focus", hideUrlTip);                // 打ち始めたら引っ込める
    el.addEventListener("input", hideUrlTip);
  });
}

/* 「複数」ボタンから、その欄の入力欄を探す（v1.19.1で直した）。
   下の段（.url-sub）は .url-cell の【外】にあるので、.url-cell を上に辿っても見つからない。
   セル（td）まで上がってから探すこと。狩り場の追加行だけは .url-cell の中に入っている。 */
const urlInputOf = (el) =>
  el?.closest("td")?.querySelector(".url-cell input, input.url-main") || null;

/* 入力欄の下の段。打った直後にも作り直せるよう、別にしてある（v1.14.0） */
function urlSubHtml(field, shown, list, key, p) {
  const multi = MULTI_FIELDS.has(field);
  /* v1.17.0: amazon／楽天の商品URLも複数持てる。2件以上なら「複数 N」を出して、押すと全部見える */
  if (!multi && hasMore(field) && p) {
    const all = urlListOf(p, field);
    const more = all.length > 1
      ? `<button type="button" class="url-more" data-urlmore="${esc(JSON.stringify(all.map((u) => ({ url: u }))))}"
           data-urltitle="${esc(URL_TITLE[field] || "URL")}"
           title="${esc(all.length)}件入っています。押すと全部出ます">複数 ${all.length}</button>`
      : "";
    const right = shown && !isAdded(view) ? dupTag(shown, key) : "";
    return (more || right)
      ? `<div class="url-sub"><span class="url-sub-l">${more}</span><span class="url-sub-r">${right}</span></div>`
      : "";
  }
  const left = multi
    ? `<button type="button" class="url-multi${list.length > 1 ? " has" : ""}"
        data-multiedit="${esc(field)}" title="仕入れ先URLを複数入れる・画像を見る"
        >複数${list.length > 1 ? ` ${list.length}` : ""}</button>`
    : "";
  let right = "";
  if (shown) {
    if (multi) {
      const r = list.length > 1 ? "" : rakuUrl(shown);   // 複数のときは「複数 N」から選ぶ
      right = r ? `<a class="raku-mini" href="${esc(r)}" target="_blank" rel="noopener noreferrer"
               tabindex="-1" title="ラクマートで開く">ラクマート</a>` : "";
    } else if (!isAdded(view)) {
      /* 「唯一／他あり」は【ショップ】側だけに出す。
         【商品】側は同じ商品が並ぶ場所なので、出しても判断の役に立たない（v1.13.2） */
      right = dupTag(shown, key);
    }
  }
  return (left || right)
    ? `<div class="url-sub"><span class="url-sub-l">${left}</span><span class="url-sub-r">${right}</span></div>`
    : "";
}

/* URLを打った直後に、その欄の「↗」と下の段を作り直す（v1.14.0）。
   描き直さずに当てるので、打ちかけの他の欄は消えない。 */
function repaintUrlCell(el) {
  const td = el.closest("td"); if (!td) return;
  const cell = td.querySelector(".url-cell"); if (!cell) return;
  const field = el.dataset.pf;
  const v = el.value.trim();
  const row = el.closest("[data-row]");
  const key = row?.dataset.row || "";

  let go = cell.querySelector(".url-go");                 // 1段目の「↗」
  if (v) {
    if (!go) {
      go = document.createElement("a");
      go.className = "url-go"; go.target = "_blank"; go.rel = "noopener noreferrer";
      go.tabIndex = -1; go.textContent = "↗";
      cell.appendChild(go);
    }
    go.href = v; go.title = v;
  } else if (go) { go.remove(); }

  const list = MULTI_FIELDS.has(field) ? safeSup(el).map((o, i) => (i === 0 ? { ...o, url: v } : o)).filter((o) => o.url) : [];
  /* 「複数 N」は、いま打ち替えた1件目を当てたうえで数え直す（v1.17.0） */
  const at = key ? locatePick(key) : null;
  const self = at && hasMore(field) ? { ...at.p, [field]: v } : null;
  const html = urlSubHtml(field, v, list, key, self);
  td.querySelector(".url-sub")?.remove();
  if (html) td.insertAdjacentHTML("beforeend", html);
  td.querySelectorAll("[data-multiedit]").forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); openSupModal(urlInputOf(b) || cell.querySelector("input")); };
  });
  td.querySelectorAll("[data-urlmore]").forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); openUrlMenu(b); };
  });
  td.querySelectorAll("[data-dup]").forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); openDupMenu(b); };
  });
}

/* 一覧のセルの中身。切り替えボタンは出さない（編集画面だけに置く） */
function urlCellHtml(o, field, cut, self = "") {
  const v = o[field] || "";
  if (!v) return '<span class="dash">—</span>';
  if (isTextMode(o, field)) return `<span class="url-plain" title="${esc(v)}">${esc(v)}</span>`;
  const multi = MULTI_FIELDS.has(field);
  const list  = multi ? supList(o) : [];
  const lines = multi ? list.map((x) => x.url) : [v];
  const head  = lines[0] || v;
  const link  = `<a href="${esc(head)}" target="_blank" rel="noopener noreferrer" title="${esc(head)}">${esc(prettyUrl(head, cut))}</a>`;
  if (lines.length < 2) {
    /* 仕入れ先URLの下は「唯一／他あり」ではなく、ラクマートへの入口にする（v1.11.0）。
       仕入れ先は他と被っているかより、向こうで開けるかのほうが要る。 */
    if (multi) {
      const r = rakuUrl(head);
      return link + (r ? `<div class="url-badges"><a class="raku-mini" href="${esc(r)}"
        target="_blank" rel="noopener noreferrer"
        title="ラクマートで開く（${esc(offerId1688(head) ? "1688の商品ID " + offerId1688(head) : "商品IDが読めないので検索へ")}）"
        >ラクマート ↗</a></div>` : dupTag(head, self));
    }
    return link + dupTag(head, self);
  }
  /* 仕入れ先が2件以上あるときは、リンクを出さずに詳細モーダルを開くボタンにする（v1.6.3）。
     どれが本命かは列の中では決められないので、開いて並べて見てもらう。 */
  if (multi && self) {
    return `<button type="button" class="sup-many" data-detail="${esc(self)}"
      title="仕入れ先が${lines.length}件あります。押すと詳細（ライバルの形状画像と仕入れ先）が開きます"
      >🔗 ${lines.length}件<span class="sup-many-x">を開く</span></button>`;
  }
  /* 2件以上。1件目を出して、残りは「複数 N」を押すと全部見える */
  return `${link}<div class="url-badges">${dupTag(head, self)}<button type="button" class="url-more"
    data-urlmore="${esc(JSON.stringify(list))}" title="${esc(lines.length)}件の仕入れ先。押すと全部出ます">複数 ${lines.length}</button></div>`;
}

/* パンくず（A > B > C）は「>」で改行して見せる。1段ずつ縦に並ぶので読みやすい */
function breadcrumbHtml(v) {
  const parts = esc(v).split(/\s*&gt;\s*/);
  if (parts.length < 2) return esc(v);
  return parts.map((x, i) => (i < parts.length - 1 ? `${x} &gt;` : x)).join("<br>");
}

/* ---------- 同じURLが他にも入っていないか ----------
   AmazonはASIN、それ以外はホスト+パスで同じものと見なす（www・末尾スラッシュ・?以降は無視）。 */
function urlKey(u) {
  const t = String(u || "").trim();
  if (!t) return "";
  const asin = asinOf(t);
  if (asin) return "amz:" + asin;
  try {
    const x = new URL(t);
    return (x.hostname.replace(/^www\./, "") + x.pathname.replace(/\/+$/, "")).toLowerCase();
  } catch { return t.toLowerCase(); }
}
let urlCount = new Map();
let urlWhere = new Map();     // urlKey → そのURLが入っている場所の一覧（v0.96.0）
/* 画面を描くたびに数え直す（行・商品の両方をまとめて1つの帳簿にする）。
   「他あり」を押したときに中身を出せるよう、件数だけでなく場所も控えておく。 */
function buildUrlIndex() {
  const m = new Map();
  const w = new Map();
  const add = (u, place) => {
    const k = urlKey(u);
    if (!k) return;
    m.set(k, (m.get(k) || 0) + 1);
    (w.get(k) || w.set(k, []).get(k)).push({ ...place, url: String(u).trim() });
  };
  for (const sec of SECTIONS) {
    if (sec.kind === "added") continue;                 // 追加した商品は他タブの商品の写し
    for (const it of itemsOf(sec.key)) {
      for (const f of URL_MODE_FIELDS) {
        if (isTextMode(it, f)) continue;
        for (const u of urlLines(it[f]))                       // 複数行ならそれぞれ数える
          add(u, { sec: sec.key, itemId: it.id, pickId: "", field: f,
                   label: it.name || it.nameAmazon || "（名称なし）", sub: "" });
      }
      for (const p of it.picks) for (const f of URL_MODE_FIELDS) {
        if (isTextMode(p, f)) continue;
        for (const u of urlLines(p[f]))
          add(u, { sec: sec.key, itemId: it.id, pickId: p.id, field: f,
                   label: p.title || "（商品名なし）", sub: it.name || it.nameAmazon || "" });
      }
    }
  }
  urlCount = m; urlWhere = w;
}
/* URL欄の項目名 → 見出し */
const URL_FIELD_LABEL = { url: "URL", urlAmazon: "amazonURL", urlRakuten: "楽天URL", urlSupplier: "仕入れ先URL" };
const urlDupes = (u) => Math.max(0, (urlCount.get(urlKey(u)) || 0) - 1);
/* URLの下に出す小さな印（押せない） */
function dupTag(u, self = "") {
  if (!String(u || "").trim()) return "";
  const n = urlDupes(u);
  if (!n) return `<span class="url-dup uniq" title="このURLはここだけです">唯一</span>`;
  return `<button type="button" class="url-dup multi" data-dup="${esc(urlKey(u))}"
    data-dupself="${esc(self)}" title="同じURLが他に${n}件あります。押すとどこに在るか出ます">他あり ${n}</button>`;
}

/* ---------- 仕入れ先URLを複数入れる（v0.98.0） ----------
   入力欄には1件目だけを出して、残りは入力欄の data-more（JSON配列）に控えておく。
   保存のときに1本の文字列へまとめる。再描画せずに済むので、打ちかけの値が消えない。 */
const safeSup = (el) => {
  try { return normSuppliers(JSON.parse(el.dataset.sup || "[]")); } catch { return []; }
};

let supTarget = null;                       // いま編集している入力欄
let supDirty  = false;                      // モーダルの中で何か変えたか（やめるときの注意用）
let supRef    = "";                         // 形状参考の画像（v1.0.0）
let supKey    = null;                       // 編集中の商品（"itemId|pickId"）。＋商品の行では null
let supTimer  = null;

/* v1.0.1: 入力したそばから保存する。
   localStorage へはその場で書くので、ページを閉じても消えない。
   GitHub へは今までどおり自動保存（4秒アイドル）に乗せる。 */
function supCommit(now) {
  if (!supTarget && !supKey && !supDraft) return;
  const list = supValues().filter((o) => o.url).sort(bySupSt);   // v1.20.1 決めたものが1件目
  /* 作りかけ（＋商品追加の窓）は、手元の下書きに書くだけ。データには入れない（v1.16.2） */
  if (supDraft) {
    supDraft.suppliers   = list;
    supDraft.urlSupplier = supUrls(list);
    supDraft.refImage    = supRef;
    return;
  }
  /* 行の「保存」が後から走っても同じ結果になるよう、入力欄の控えも合わせる */
  if (supTarget) {
    supTarget.value = list[0]?.url || "";
    supTarget.dataset.sup = JSON.stringify(list);
    supTarget.dataset.ref = supRef;
    const btn = supTarget.closest("td")?.querySelector("[data-multiedit]");
    if (btn) {
      btn.classList.toggle("has", list.length > 1);
      btn.textContent = list.length > 1 ? `複数 ${list.length}` : "複数";
    }
  }
  if (!supKey) return;                       // ＋商品の入力行はまだ商品が無いので控えだけ
  const write = () => {
    const at = locatePick(supKey);
    if (!at) return;
    /* 中身が今と同じなら何もしない（v1.13.3）。
       開いて閉じただけで「未保存」になってしまっていた。 */
    const nextUrls = supUrls(list);
    const same = JSON.stringify(at.p.suppliers || []) === JSON.stringify(list)
      && (at.p.urlSupplier || "") === nextUrls
      && (at.p.refImage || "") === (supRef || "");
    if (same) return;
    at.p.suppliers   = list;
    at.p.urlSupplier = nextUrls;
    at.p.refImage    = supRef;
    at.it.updatedAt  = nowIso();
    persistLocal(); markDirty(true);         // ← ここで端末に残る
    supSaved();
  };
  clearTimeout(supTimer);
  if (now) write(); else supTimer = setTimeout(write, 350);
}
function supSaved() {
  const el = $("supSaved");
  if (!el) return;
  el.textContent = "保存しました " + new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  el.classList.add("on");
  clearTimeout(supSaved._t);
  supSaved._t = setTimeout(() => el.classList.remove("on"), 2200);
}

/* ---------- 形状参考（左側） ----------
   画像をドラッグ＆ドロップ、貼り付け、URL入力のどれでも入れられる。
   ファイルは大きいままだと products.json が膨らむので、長辺900pxのJPEGに縮めてから持つ。 */
function paintSupRef() {
  const box = $("supRefBox");
  box.classList.toggle("has", Boolean(supRef));
  box.innerHTML = supRef
    ? `<img src="${esc(supRef)}" alt="ライバルの形状画像"
         onerror="this.onerror=null;this.closest('#supRefBox').classList.add('ng')">
       <button type="button" class="sup-ref-clear" id="supRefClear" title="この画像を外す">✕</button>`
    : `<div class="sup-ref-empty">
         <div class="sup-ref-ico">🖼</div>
         <div class="sup-ref-tx">ライバルの形状画像をここにドロップ<br><span>貼り付け（Ctrl+V）／下にURLでも可</span></div>
       </div>`;
  const cl = $("supRefClear");
  if (cl) cl.onclick = () => { supRef = ""; supDirty = true; $("supRefUrl").value = ""; paintSupRef(); supCommit(true); };
}

/* 商品を1件消す。元は一発で消えていたので、必ず一度きく（v1.13.4） */
function delPick(key) {
  const at = locatePick(key);
  if (!at) return false;
  const name = at.p.title || at.p.urlAmazon || at.p.urlRakuten || "（名前なし）";
  if (!confirm(`この商品を削除します。元に戻せません。\n\n${name}`)) return false;
  at.it.picks = at.it.picks.filter((x) => x.id !== at.p.id);
  at.it.updatedAt = nowIso();
  editPicks.delete(key);
  upsert(at.sec, at.it);
  logLine("削除", `商品を削除: ${name}`);
  toast("商品を削除しました");
  return true;
}

/* ---------- ライバル状況に合わせて買付を決める（v1.13.1） ----------
   楽天ライバル状況を赤系（激戦・売れそうにない など）にしたら、
   その場で買付を「買付不可」にする。赤から戻したら「買付前」に戻す。

   触るのは「買付前」と「買付不可」の2つだけ。
   買付予定・仕入れ確定・買付済は進んでいるので触らない。
   スキップ（ピンク）も、わざわざ選んだものなので触らない。
   値を決め打ちにすると項目管理で足した選択肢が漏れるので、
   先頭かどうか・色が何かで決める（v1.5.0からの決まりごと）。 */
function autoBuyFromRival(p) {
  if (!hasField("buy") || !hasField("rival")) return null;
  const buys  = stList("buy");
  const first = buys[0];                                  // 先頭＝買付前
  const ng    = buys.find((o) => o.color === "red");      // 赤＝買付不可（ピンクのスキップとは別）
  if (!first || !ng || first.v === ng.v) return null;
  const cur = pickVal(p, "buy");
  if (cur !== first.v && cur !== ng.v) return null;       // 進んでいるもの・スキップは触らない
  const rv  = stList("rival").find((o) => o.v === pickVal(p, "rival"));
  const red = Boolean(rv && NG_COLORS.has(rv.color));
  const want = red ? ng : first;
  if (cur === want.v) return null;
  setPickVal(p, "buy", want.v);
  return want;
}

/* ---------- 画像を決めた大きさ以内に収める（v1.12.1） ----------
   ここで作った data URL は products.json にそのまま入る。つまりここの大きさが、
   そのまま毎回の保存の重さになる。

   v1.12.0 まで「長辺900px以下なら手を付けずそのまま入れる（400KBまで）」という
   抜け道があった。スクリーンショットのPNGは見た目が小さくても数百KBあるので、
   1枚入れただけで保存が壊れるほど膨らむことがあった。
   いまは必ず描き直して、予算に収まるまで品質と大きさを落とす。 */
const IMG_MAX    = 760;          // 長辺。形がわかればよいので、これで足りる
const IMG_BUDGET = 90 * 1024;    // data URL の文字数の上限

/* 何回か試して、予算に収まったところで止める */
function shrinkFromSrc(src, max = IMG_MAX, budget = IMG_BUDGET) {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => {
      const c = document.createElement("canvas");
      const ctx = c.getContext("2d");
      /* webp のほうが同じ見た目でずっと小さい。使えなければ jpeg */
      const type = c.toDataURL("image/webp", 0.7).startsWith("data:image/webp") ? "image/webp" : "image/jpeg";
      const draw = (w) => {
        const k = Math.min(1, w / Math.max(im.width, im.height));
        c.width  = Math.max(1, Math.round(im.width  * k));
        c.height = Math.max(1, Math.round(im.height * k));
        ctx.fillStyle = "#fff";                      // 透過は白地にしておく（jpegで黒くならないように）
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(im, 0, 0, c.width, c.height);
      };
      let out = "";
      for (const [w, q] of [[max, .72], [max, .6], [Math.round(max * .8), .58],
                            [Math.round(max * .6), .55], [Math.round(max * .45), .5]]) {
        draw(w);
        out = c.toDataURL(type, q);
        if (out.length <= budget) break;
      }
      resolve(out);
    };
    im.onerror = () => resolve("");
    im.src = src;
  });
}

function shrinkImage(file, max = IMG_MAX, budget = IMG_BUDGET) {
  return new Promise((resolve) => {
    const fr = new FileReader();
    fr.onload = () => shrinkFromSrc(String(fr.result), max, budget).then(resolve);
    fr.onerror = () => resolve("");
    fr.readAsDataURL(file);
  });
}
async function takeSupRefFile(file) {
  if (!file || !/^image\//.test(file.type)) { toast("画像ファイルを入れてください", true); return; }
  const url = await shrinkImage(file);
  if (!url) { toast("画像を読めませんでした", true); return; }
  supRef = url; supDirty = true; paintSupRef(); supCommit(true);
  const kb = Math.round(url.length / 1024);
  logLine("画像", `形状画像を取り込み ${kb}KB`);
  toast(`ライバルの形状画像を入れました（${kb}KB）`);
}

/* 画像URL欄に data: を直に貼られたとき用。長いものはここで縮める（v1.12.1） */
async function takeRefUrl(u) {
  if (!u.startsWith("data:image/") || u.length <= IMG_BUDGET) return u;
  const small = await shrinkFromSrc(u);
  if (!small) return u;
  logLine("画像", `貼られた画像を縮めた ${Math.round(u.length / 1024)}KB → ${Math.round(small.length / 1024)}KB`);
  toast(`画像を ${Math.round(small.length / 1024)}KB に縮めました`);
  return small;
}

/* 行の編集中にある入力欄から開く（今までの入口） */
function openSupModal(inputEl) {
  supTarget = inputEl;
  supKey = inputEl.closest("[data-row]")?.dataset.row || null;
  supRef = inputEl.dataset.ref || "";
  const list = safeSup(inputEl);
  if (list.length) list[0] = { ...list[0], url: inputEl.value.trim() };
  else if (inputEl.value.trim()) list.push({ url: inputEl.value.trim(), img: "", memo: "" });
  showSupModal(list);
}
/* 表の操作列から直に開く（v1.1.0）。編集中でなくてよい。
   v1.16.1: ［基本情報］［仕入れ先］のどちらを押したかで、開く面を決める */
function openSupFor(key, pane = "all") {
  const at = locatePick(key);
  if (!at) { toast("この商品が見つかりませんでした", true); return; }
  supTarget = null;
  supKey = key;
  supRef = at.p.refImage || "";
  showSupModal(supList(at.p), pane);
}
function showSupModal(list, pane = "ref") {
  supImgAt = { amazon: 0, rakuten: 0 };          // v1.19.0: 何枚目を見ていたかは持ち越さない
  /* どの商品か分かっているときだけ、削除を出す（v1.13.4）。作りかけには出さない */
  const del = $("supDel");
  if (del) del.hidden = !supKey;
  supDirty = false;
  paintSupRef();
  paintSupHead();
  paintSupFoot();
  $("supRefUrl").value = /^https?:/i.test(supRef) ? supRef : "";
  renderSupRows(list.filter((o) => o.url).length ? list : [{ url: "", img: "", memo: "", st: "" }]);
  setSupPane(supHasPick() ? pane : "ref");      // 商品が分からないときは基本情報を出せない
  $("supModal").hidden = false;
  if (supPane === "ref") setTimeout(() => $("supRows").querySelector(".sup-in")?.focus(), 30);
  else setTimeout(() => $("supAll").querySelector(".sa-title")?.focus(), 30);
}

/* =========================================================
   モーダルの2つの面（v1.16.0）
     ref … ライバルの形状画像と仕入れ先（今までのもの）
     all … この商品に登録されている全部の項目を、その場で打ち替える
   ========================================================= */let supPane = "all";
/* 「＋ 商品追加」で作りかけの商品（v1.16.2）。
   まだ data には入れない。［追加する］を押した時点で直接追加の置き場に入れる。
   途中でやめても空の行が残らないようにするため。 */
let supDraft = null;
let supDraftTo = null;          // 作りかけの行き先 { sec, itemId }。null なら直接追加の置き場
let supImgSide = "amazon";                      // 大きく出すほうに選んだモール（押して変える）
/* v1.19.0: モールごとに「何枚目を大きく出すか」。枚数が減ったら最後の1枚に寄せる */
let supImgAt = { amazon: 0, rakuten: 0 };
/* 実際に大きく出すほう（v1.16.5）。
   選んだほうに画像が無くて、もう片方に入っていれば、そちらを出す。
   「登録されているほうが大きく出る／両方あれば選んだほう」という決まり。 */
function shownImgSide(p) {
  const other = supImgSide === "amazon" ? "rakuten" : "amazon";
  if (p?.[PSIDE(supImgSide).img]) return supImgSide;
  if (p?.[PSIDE(other).img]) return other;
  return supImgSide;
}
/* そのモールの画像を全部（v1.19.0）。1枚目は今までの欄、2枚目以降は …More の配列 */
const imgListOf = (p, k) => urlListOf(p, PSIDE(k).img);
/* そのモールで大きく出す1枚の番号。消して減ったときは最後の1枚へ寄せる */
function shownImgIdx(p, k) {
  const n = imgListOf(p, k).length;
  if (!n) return 0;
  return Math.min(Math.max(supImgAt[k] || 0, 0), n - 1);
}
/* いま大きく出している1枚 */
function shownImgSrc(p) {
  const k = shownImgSide(p);
  return imgListOf(p, k)[shownImgIdx(p, k)] || "";
}

const SUP_TTL = { ref: "ライバルの形状画像と仕入れ先", all: "この商品の基本情報" };
/* いま開いている商品。作りかけなら、まだどこにも属していない */
function supAt() {
  if (supDraft) return { sec: DIRECT_SEC, it: null, p: supDraft, draft: true };
  return supKey ? locatePick(supKey) : null;
}
const supHasPick = () => Boolean(supDraft || supKey);

function setSupPane(p) {
  supPane = supHasPick() ? p : "ref";
  $("supTabs").querySelectorAll("[data-suptab]").forEach((b) => {
    b.classList.toggle("on", b.dataset.suptab === supPane);
    /* どの商品か分からないとき（狩り場の「＋ 商品」の入力行から開いたとき）は基本情報を押せない */
    const off = b.dataset.suptab === "all" && !supHasPick();
    b.disabled = off;
    if (off) b.title = "先に商品を追加すると開けます";
  });
  document.querySelectorAll("#supModal [data-suppane]").forEach((el) => {
    el.hidden = el.dataset.suppane !== supPane;
  });
  /* 商品の窓も色を分ける（v1.16.7）。新しく足すときはピンク、既にある商品は青緑 */
  const mbox = document.querySelector("#supModal .modal");
  mbox.classList.add("m-tone");
  mbox.classList.toggle("m-new", Boolean(supDraft));
  mbox.classList.toggle("m-shohin", !supDraft);
  $("supTtl").innerHTML = supDraft
    ? `<span class="m-chip">商品</span>✨ 新しい商品を追加`
    : `<span class="m-chip">商品</span>📦 ${esc(SUP_TTL[supPane] || SUP_TTL.ref)}`;
  $("supCnt").hidden = supPane !== "ref";
  if (supPane === "all") renderSupAll();
}

/* 下のボタンを、ふつうの編集と「作りかけ」で切り替える（v1.16.2） */
function paintSupFoot() {
  const add = Boolean(supDraft);
  $("supOk").textContent      = add ? "キャンセル" : "閉じる";
  $("supSaveOk").textContent  = add ? "＋ この内容で追加" : "💾 保存して閉じる";
  $("supSaveOk").title        = add ? "この内容で商品を1件足します" : "GitHubへ保存してから閉じます";
  $("supFootNote").textContent = add
    ? "商品名か、どちらかの商品URLが1つあれば足せます"
    : "入力したそばから保存されます";
}

/* 「＋ 商品追加」から開く（v1.16.2）。行を足さずに、この窓だけで作る */
function blankPick() {
  return {
    id: uid(), addedAt: today(), title: "",
    urlAmazon: "", urlRakuten: "", imageAmazon: "", imageRakuten: "",
    suppliers: [], urlSupplier: "", refImage: "",
    sales30: "", memo: "", orderUrl: "", modes: {},
    rankAmazon: "", rankRakuten: "", rankNameAmazon: "", rankNameRakuten: "",
    amazonMore: [], rakutenMore: [], orderMore: [], imageAmazonMore: [], imageRakutenMore: [],
    ...Object.fromEntries(Object.values(BUILTIN_VAL).map((k) => [k, stFirst(k)])),
    st: Object.fromEntries(stFields().filter((f) => !BUILTIN_VAL[f.key]).map((f) => [f.key, stFirst(f.key)])),
  };
}
function openNewPickModal() {
  supTarget = null; supKey = null; supRef = "";
  $("supSaved").textContent = ""; $("supSaved").classList.remove("on");   // 前の編集の名残を消す
  supDraft = blankPick();
  supDraftTo = null;
  supImgSide = "amazon";
  showSupModal([], "all");
}
/* 作りかけを本当に足す。足せなければ false を返して窓は開いたまま */
function commitDraft() {
  const d = supDraft;
  if (!d) return false;
  if (!d.title && !d.urlAmazon && !d.urlRakuten) {
    toast("商品名か、amazon／楽天のURLをどれか1つは入れてください", true);
    setSupPane("all");
    setTimeout(() => $("supAll").querySelector("[data-af='title']")?.focus(), 30);
    return false;
  }
  /* 出所で選んだ行があれば、そこへ。無ければ直接追加の置き場（v1.18.0） */
  const to = supDraftTo && itemsOf(supDraftTo.sec).find((x) => x.id === supDraftTo.itemId);
  const sec = to ? supDraftTo.sec : DIRECT_SEC;
  const it = to || directItem();
  it.picks.unshift(d);
  it.updatedAt = nowIso();
  persistLocal(); markDirty(true);
  supDraft = null; supDraftTo = null;
  supKey = `${it.id}|${d.id}`;                  // 以後はふつうの編集として扱う
  if (d.urlAmazon  && !d.imageAmazon)  fetchPickImage(sec, it.id, d.id, "amazon");
  if (d.urlRakuten && !d.imageRakuten) fetchPickImage(sec, it.id, d.id, "rakuten");
  toast("商品を追加しました" + (d.urlAmazon || d.urlRakuten ? "（画像は裏で取得します）" : ""));
  return true;
}

/* =========================================================
   基本情報の面（v1.16.2 で作り直し）
   左に大きな画像と日付・状態、右に商品名とURL。
   ========================================================= */
function renderSupAll() {
  const box = $("supAll");
  const at  = supAt();
  if (!at) { box.innerHTML = `<p class="sup-note">商品が見つかりませんでした。</p>`; return; }
  const { sec, it, p, draft } = at;
  const S = SEC(sec);

  /* ---- 左：大きな画像と、amazon／楽天の置き場（v1.16.5で作り直し） ----
     下の2枠にドラッグ＆ドロップで入れられる。入っているほうが自動で大きく出て、
     両方入っていれば押したほうが大きくなる。 */
  const sd  = PSIDE(shownImgSide(p));
  const src = shownImgSrc(p);
  /* 下の置き場（v1.19.0で縦に積めるように）。
     モールごとに1列。入れた順に下へ伸びて、いちばん下が「＋ もう1枚」の枠。
     枠ごとがドロップ先で、押すとその1枚が上で大きくなる。 */
  const slotOne = (k, u, i, on) => {
    const x = PSIDE(k);
    return `<div class="sa-slot${on ? " on" : ""}${u ? "" : " noimg"}"
         data-imgslot="${esc(k)}" data-imgidx="${i}" tabindex="0"
         title="${esc(`${x.label}の画像 ${i + 1}枚目。押すと大きく出ます（ここに落とすと差し替え）`)}">
      <div class="sa-slot-box">
        <img src="${esc(u)}" alt="" referrerpolicy="no-referrer"
             onerror="this.onerror=null;this.closest('.sa-slot').classList.add('ng')">
      </div>
      <span class="sa-slot-n">${i + 1}</span>
      <button type="button" class="sa-slot-x" data-imgclear="${esc(k)}" data-imgidx="${i}"
              title="${esc(`${x.label}の${i + 1}枚目を消す`)}">✕</button>
      ${on ? `<span class="sa-slot-main">メイン</span>` : ""}
      <input type="file" class="sa-slot-file" data-imgfile="${esc(k)}" data-imgidx="${i}"
             accept="image/*" hidden>
    </div>`;
  };
  const slotAdd = (k, n) => {
    const x = PSIDE(k);
    return `<div class="sa-slot sa-add noimg" data-imgslot="${esc(k)}" data-imgadd="1" tabindex="0"
         title="${esc(n ? `${x.label}の画像をもう1枚足す` : `${x.label}の画像をここに落とせます`)}">
      <div class="sa-slot-box">
        <span class="sa-slot-drop">${n ? "＋ もう1枚" : "ドラッグ＆<br>ドロップ"}</span>
      </div>
      <input type="file" class="sa-slot-file" data-imgfile="${esc(k)}" data-imgidx="-1"
             accept="image/*" hidden multiple>
    </div>`;
  };
  const slotCol = (k) => {
    const x = PSIDE(k);
    const list = imgListOf(p, k);
    const here = k === sd.k;
    const sel  = shownImgIdx(p, k);
    return `<div class="sa-col${here ? " on" : ""}" data-imgcol="${esc(k)}">
      <div class="sa-col-hd">
        <span class="sa-slot-lb">${esc(x.label)}</span>
        ${list.length > 1 ? `<span class="sa-col-n">${list.length}枚</span>` : ""}
      </div>
      <div class="sa-col-list">
        ${list.map((u, i) => slotOne(k, u, i, here && i === sel)).join("")}
        ${list.length < MORE_MAX(x.img) + 1 ? slotAdd(k, list.length) : ""}
      </div>
    </div>`;
  };
  const imgPane = `
    <div class="sa-shot${src ? "" : " none"}" data-imgslot="${esc(sd.k)}">
      ${src
        ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer" title="${esc(src)}"
             onerror="this.onerror=null;this.closest('.sa-shot').classList.add('ng')">`
        : `<span class="sa-shot-none">${esc(sd.label)}の画像はまだありません<br>
             <small>下の枠にドラッグ＆ドロップで入れられます（何枚でも足せます）</small></span>`}
    </div>
    <div class="sa-slots">${slotCol("amazon")}${slotCol("rakuten")}</div>
    <div class="sa-imgrow">
      <input class="input-sm sa-f" data-aimg="${esc(sd.k)}" type="url"
             value="${esc(src.startsWith("data:") ? "" : src)}"
             placeholder="${src.startsWith("data:")
               ? esc(`${sd.label} ${shownImgIdx(p, sd.k) + 1}枚目：貼り付けた画像が入っています`)
               : esc(`${sd.label} ${shownImgIdx(p, sd.k) + 1}枚目の画像URLを貼り付け`)}">
      <button type="button" class="btn btn-ghost btn-xs sa-refetch" data-side="${esc(sd.k)}"
              ${p[sd.url] ? "" : "disabled"}
              title="${p[sd.url] ? "商品URLのページから取り直します" : "先に商品URLを入れてください"}">🔄 取り直す</button>
    </div>`;

  /* ---- 左：状態 ---- */
  const stat = stFields().map((f) => `<label class="sa-st">
    <span class="sa-st-lb">${esc(stTitle(f.key))}</span>
    ${stButton(stList(f.key), pickVal(p, f.key), `data-asts="${esc(f.key)}"`)}
  </label>`).join("");

  /* ---- 右：URL欄 ---- */
  const go = (u) => u
    ? `<a class="sa-go" href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="${esc(u)}">↗</a>`
    : `<span class="sa-go off" title="URLがありません">↗</span>`;
  /* 1つの欄に複数のURLを持てる（v1.17.0）。1件目は今までどおり、＋で2件目以降を足す */
  const urlRow = (f, ph, type = "url") => {
    const list = urlRowsOf(p, f);
    const rows = list.map((u, i) => `<div class="sa-urlbox sa-multi-row">
        <span class="sa-mn">${i + 1}</span>
        <input class="input-sm sa-u" data-au="${esc(f)}" data-ai="${i}" type="${esc(type)}"
               value="${esc(u)}" placeholder="${esc(i ? ph + "（2件目以降）" : ph)}">
        ${f === "orderUrl" ? go(orderLink(u)) : go(u)}
        ${list.length > 1
          ? `<button type="button" class="sa-ux" data-aux="${esc(f)}" data-ai="${i}"
               title="この行を消す">✕</button>`
          : `<span class="sa-ux off" aria-hidden="true"></span>`}
      </div>`).join("");
    return `<div class="sa-multi" data-afield="${esc(f)}">${rows}
      <button type="button" class="btn btn-ghost btn-xs sa-uadd" data-auadd="${esc(f)}"
              title="${esc(ph)}をもう1件足す">＋ 追加</button>
    </div>`;
  };
  /* 商品URLと、その下にランキングURL（v1.16.4）。
     狩り場から拾った商品は、まだ何も入れていなければ元の行のURLを薄く見せる。
     打てばこの商品そのもののURLになり、表の「amazonランキング／楽天ライURL」列もそちらを出す。 */
  const inherit = (side) => (it ? (side === "amazon" ? it.urlAmazon : it.urlRakuten) : "") || "";
  const urlBox = (label, f, ph, rf, rlabel, side) => {
    const inh  = inherit(side);
    const nf   = side === "amazon" ? "rankNameAmazon" : "rankNameRakuten";
    const inhN = (it ? (side === "amazon" ? it.nameAmazon : it.name) : "") || "";
    const busy = genreBusyKey === nf;
    return `<div class="sa-fld">
    <div class="sa-fld-lb">${esc(label)}</div>
    ${urlRow(f, ph)}
    <div class="sa-fld-lb sa-sub-lb">${esc(rlabel)}</div>
    <div class="sa-urlbox">
      <input class="input-sm sa-f" data-af="${esc(rf)}" type="url" value="${esc(p[rf] || "")}"
             placeholder="${esc(inh ? "元の行: " + prettyUrl(inh, 42) : "ランキングページのURL")}"
             title="${esc(inh && !p[rf] ? "空のままなら、元の行のURLを使います\n" + inh : "")}">
      ${go(p[rf] || inh)}
    </div>
    <div class="sa-urlbox sa-genre">
      <input class="input-sm sa-f" data-af="${esc(nf)}" type="text" value="${esc(p[nf] || "")}"
             ${busy ? "disabled" : ""}
             placeholder="${esc(busy ? "取得中…"
               : inhN && !p[nf] ? "元の行: " + inhN
               : "カテゴリー名（URLを入れると取りにいきます）")}"
             title="${esc(inhN && !p[nf] ? "空のままなら、元の行の名前を使います\n" + inhN
               : "例）日用品雑貨・文房具・手芸 > 防災関連グッズ > 笛・ホイッスル")}">
      <button type="button" class="btn btn-ghost btn-xs sa-genre-btn" data-genre="${esc(side)}"
              ${busy || !(p[rf] || inh) ? "disabled" : ""}
              title="${esc(p[rf] || inh ? "ランキングページから名前を取りにいきます" : "先にランキングURLを入れてください")}"
        >${busy ? "取得中…" : "🔄 取得"}</button>
    </div>
  </div>`;
  };

  const sups = supList(p).filter((o) => o.url);

  box.innerHTML = `
    <div class="sa-wrap">
      <aside class="sa-left">
        <div class="sa-fld-lb">メイン画像</div>
        ${imgPane}

        <div class="sa-pair">
          <label class="sa-fld"><span class="sa-fld-lb">追加日</span>
            <input class="input-sm sa-f" data-af="addedAt" type="date" value="${esc(p.addedAt || "")}"></label>
          <label class="sa-fld"><span class="sa-fld-lb">30日販売数</span>
            <input class="input-sm sa-f" data-af="sales30" type="text" inputmode="numeric"
                   value="${esc(p.sales30 || "")}" placeholder="—"></label>
        </div>

        <div class="sa-fld">
          <div class="sa-fld-lb">出所</div>
          <div class="sa-src">
            ${S.side ? `<span class="src-side ${SIDE(S.side).cls}">${esc(SIDE(S.side).label.replace(/\n/g, " "))}</span>`
                     : `<span class="src-side sd-direct">直接追加</span>`}
          </div>
          ${srcPickerHtml(at)}
        </div>

        <h3 class="sa-sec-ttl">状態</h3>
        <div class="sa-sts">${stat}</div>
      </aside>

      <section class="sa-right">
        <div class="sa-fld sa-ttl-fld">
          <div class="sa-fld-lb">商品名</div>
          <input class="input-sm sa-f sa-title" data-af="title" type="text"
                 value="${esc(p.title || "")}" placeholder="商品名">
        </div>

        <div class="sa-pair">
          ${urlBox(urlFullLabel("urlAmazon"), "urlAmazon", "https://www.amazon.co.jp/…",
                   "rankAmazon", "amazonランキングURL", "amazon")}
          ${urlBox(urlFullLabel("urlRakuten"), "urlRakuten", "https://item.rakuten.co.jp/…",
                   "rankRakuten", "楽天ランキングURL", "rakuten")}
        </div>

        <section class="sa-card sa-card-sup">
          <div class="sa-card-hd"><span class="sa-card-ttl">🏭 仕入れ先</span>
            <span class="sa-card-sub">1件目が一覧に出ます</span>
            ${draft ? "" : `<button type="button" class="btn btn-ghost btn-xs sa-toref"
              title="画像つきで並べ替えたいときはこちら">🥊 画像つきで編集</button>`}</div>
          ${sups.map((o, i) => `<div class="sa-sup"><span class="sa-sup-n">#${i + 1}</span>
            <a href="${esc(o.url)}" target="_blank" rel="noopener noreferrer" title="${esc(o.url)}">${esc(o.url)}</a>
            ${stButton(stList(SUP_ST_KEY), o.st || "",
                       `data-asupst="${i}" data-v="${esc(o.st || "")}"`, "sup-st sa-sup-st")}</div>`).join("")}
          <div class="sa-urlbox">
            <input class="input-sm sa-supadd" type="url"
                   placeholder="${sups.length ? "もう1件足す（任意）" : "仕入れ先URL（任意）"}">
            <button type="button" class="btn btn-ghost btn-xs sa-supbtn">＋ 足す</button>
          </div>
        </section>

        <section class="sa-card sa-card-raku">
          <div class="sa-card-hd"><span class="sa-card-ttl">🛒 ラクマート</span>
            <span class="sa-card-sub">注文番号だけでも ↗ で飛べます</span></div>
          ${urlRow("orderUrl", "ラクマートURL / 注文番号", "text")}
          <div class="sa-ordno" id="saOrdNo">${orderNoHtml(p.orderUrl, p)}</div>
        </section>

        <div class="sa-fld sa-memo-fld">
          <div class="sa-fld-lb">メモ</div>
          <textarea class="sa-memo sa-f" data-af="memo" rows="4" placeholder="メモ">${esc(p.memo || "")}</textarea>
        </div>
      </section>
    </div>`;

  bindSupAll(box);
}

/* ラクマートURLの下に、枝番を落とした注文番号を出す（v1.16.5）。
   2026122314310385-2147 を入れたら 2026122314310385 の部分。
   欄にはURLがそのまま入っていて読み取りづらいので、まとまりの番号だけ抜き出して見せる。 */
function orderNoHtml(v, self) {
  const no = orderNoOf(v);
  if (!no) return "";
  const day = orderDay(v);
  const ymd = day ? `${day.slice(0, 4)}/${day.slice(4, 6)}/${day.slice(6, 8)}` : "";
  /* 同じ注文（枝番ちがい）が他にもあるか */
  let same = 0;
  for (const r of allPicks()) {
    if (self && r.p.id === self.id) continue;
    if (r.p.orderUrl && orderNoOf(r.p.orderUrl) === no) same++;
  }
  return `<span class="sa-ordno-lb">注文番号</span>
    <b class="sa-ordno-v">${esc(no)}</b>
    ${ymd ? `<span class="sa-ordno-d">${esc(ymd)} の注文</span>` : ""}
    ${same ? `<span class="sa-ordno-n">同じ注文があと ${same} 件</span>` : ""}`;
}

/* ランキングURLが空のとき、元の行から引き継ぐURL（v1.16.4） */
function inheritOf(at, f) {
  if (!at?.it) return "";
  return (f === "rankAmazon" ? at.it.urlAmazon : at.it.urlRakuten) || "";
}

/* ランキングページからカテゴリー名を取りにいく（v1.16.5）。
   狩り場の「⟳ ジャンル一括取得」と同じ fetchGenre を使う。
   取れなければ何もしない（欄は手で打てるようにしてある）。 */
let genreBusyKey = null;
/* 取得中・取得後の見た目だけを差し替える。
   v1.16.5【重要】ここで renderSupAll() を呼ぶと面ごと作り直してしまい、
   取りにいっているあいだに次の欄へ打った内容が消える。欄とボタンだけ触ること。 */
function paintGenreUI(side) {
  const box = $("supAll");
  const nf  = side === "amazon" ? "rankNameAmazon" : "rankNameRakuten";
  const rf  = side === "amazon" ? "rankAmazon" : "rankRakuten";
  const at  = supAt();
  const inp = box.querySelector(`[data-af="${nf}"]`);
  const btn = box.querySelector(`.sa-genre-btn[data-genre="${side}"]`);
  if (!at || !inp || !btn) return;
  const busy = genreBusyKey === nf;
  const hasUrl = Boolean(at.p[rf] || inheritOf(at, rf));
  inp.disabled = busy;
  if (!busy && document.activeElement !== inp) inp.value = at.p[nf] || "";
  btn.disabled = busy || !hasUrl;
  btn.textContent = busy ? "取得中…" : "🔄 取得";
}
async function fetchRankName(side, quiet) {
  const nf = side === "amazon" ? "rankNameAmazon" : "rankNameRakuten";
  const rf = side === "amazon" ? "rankAmazon" : "rankRakuten";
  if (genreBusyKey) return;
  const at0 = supAt();
  if (!at0) return;
  const url = at0.p[rf] || inheritOf(at0, rf);
  if (!url) return;
  genreBusyKey = nf;
  paintGenreUI(side);
  let name = "";
  try { name = await fetchGenre(url, logLine); } catch { name = ""; }
  genreBusyKey = null;
  const at = supAt();                            // 待っているあいだに閉じられたかもしれない
  if (!at || $("supModal").hidden) return;
  if (name && at.p[nf] !== name) {
    at.p[nf] = name;
    if (!at.draft) { at.it.updatedAt = nowIso(); persistLocal(); markDirty(true); supSaved(); }
    toast(`カテゴリー名を取り込みました：${name}`);
  } else if (!name && !quiet) {
    toast("ページから名前が取れませんでした。手で入れてください", true);
  }
  if (supPane === "all") paintGenreUI(side);
}

/* ---------- 出所を選び直す（v1.18.0） ----------
   直接追加で足した商品を、あとから狩り場の行にぶら下げ直せるようにする。
   中では「その商品を別の行の picks へ移す」だけ。商品そのものは何も変わらない。 */
const SRC_SECS = () => [SEC(DIRECT_SEC), ...SECTIONS.filter((x) => !isAdded(x.key) && !x.hidden)];

/* ---------- URLからどの店のものか割り出す（v1.18.1） ----------
   楽天は item.rakuten.co.jp/<店ID>/… / www.rakuten.co.jp/<店ID>/ という作りなので、
   最初のパスがそのまま店ID。ランキングURL（ranking.rakuten.co.jp/…）は店ではないので空を返す。 */
function shopKeyOfUrl(u) {
  try {
    const x = new URL(String(u || "").trim());
    const h = x.hostname.replace(/^www\./i, "").toLowerCase();
    if (h !== "item.rakuten.co.jp" && h !== "rakuten.co.jp") return "";
    const seg = x.pathname.split("/").filter(Boolean);
    return (seg[0] || "").toLowerCase();
  } catch { return ""; }
}
/* その商品のURLから拾える店ID（複数URLぶん全部） */
const pickShopKeys = (p) => new Set(
  urlListOf(p, "urlRakuten").map(shopKeyOfUrl).filter(Boolean));
/* 狩り場の行（ライバル店）の店ID */
const itemShopKey = (it) => shopKeyOfUrl(it?.urlRakuten || "");
const itemLabel = (it) => it.name || it.nameAmazon || "（名称なし）";
function srcItemsOf(secKey) {
  if (secKey === DIRECT_SEC) return [];
  return itemsOf(secKey).slice().sort((a, b) => itemLabel(a).localeCompare(itemLabel(b), "ja"));
}
function srcPickerHtml(at) {
  const curSec = at.draft ? (supDraftTo?.sec || DIRECT_SEC) : at.sec;
  const curIt  = at.draft ? (supDraftTo?.itemId || "") : (at.it?.id || "");
  const list = srcItemsOf(curSec);
  /* v1.18.1: 商品の楽天URLから店を割り出して、それらしい行に印を付ける */
  const keys = pickShopKeys(at.p);
  const hit = (x) => keys.size > 0 && keys.has(itemShopKey(x));
  const hitAny = list.some(hit);
  const shopName = [...keys][0] || "";
  return `<div class="sa-srcpick">
    <select class="input-sm sa-srcsec" title="どの狩り場から拾ったことにするか">
      ${SRC_SECS().map((x) => `<option value="${esc(x.key)}"${x.key === curSec ? " selected" : ""}
        >${esc(x.icon || "")} ${esc(x.label)}</option>`).join("")}
    </select>
    ${curSec === DIRECT_SEC
      ? `<select class="input-sm sa-srcitem" disabled><option>（狩り場を通していません）</option></select>`
      : `<select class="input-sm sa-srcitem${hitAny ? " has-hit" : ""}"
           title="${esc(SEC(curSec).nameLabel || "行")}を選ぶ">
          ${list.length
            ? list.map((x) => `<option value="${esc(x.id)}"${x.id === curIt ? " selected" : ""}
                ${hit(x) ? ` class="sa-opt-hit"` : ""}
                >${hit(x) ? "✓ " : ""}${esc(itemLabel(x))}</option>`).join("")
            : `<option value="">（この狩り場にまだ行がありません）</option>`}
        </select>`}
    ${shopName
      ? `<div class="sa-shophint${hitAny ? " hit" : ""}">
           <span class="sa-shophint-lb">このURLの店</span>
           <b>${esc(shopName)}</b>
           <span class="sa-shophint-x">${hitAny
             ? "✓ の行がそれです"
             : (curSec === "rivals" ? "この狩り場にはまだ無いようです" : "楽天ライバルで探せます")}</span>
         </div>`
      : ""}
  </div>`;
}
/* 商品を別の行へ移す。移せたら新しいキーを返す */
function movePickTo(key, toSec, toItemId) {
  const at = locatePick(key);
  if (!at) return null;
  const to = toSec === DIRECT_SEC
    ? directItem()
    : itemsOf(toSec).find((x) => x.id === toItemId);
  if (!to || to.id === at.it.id) return null;
  at.it.picks = at.it.picks.filter((x) => x.id !== at.p.id);
  at.it.updatedAt = nowIso();
  to.picks.unshift(at.p);
  to.updatedAt = nowIso();
  persistLocal(); markDirty(true);
  logLine("出所", `「${at.p.title || "（名前なし）"}」を ${SEC(toSec).label} / ${itemLabel(to)} に移しました`);
  return `${to.id}|${at.p.id}`;
}

/* 基本情報の面の入力を、そのまま商品に書き込む（作りかけなら手元の下書きへ） */
function bindSupAll(box) {
  const write = (f, v) => {
    const at = supAt();
    if (!at) return null;
    if ((at.p[f] ?? "") === v) return null;              // 変わっていないなら触らない（v1.13.3と同じ考え）
    at.p[f] = v;
    if (at.draft) return at;                             // 下書きはまだデータに入れない
    at.it.updatedAt = nowIso();
    persistLocal(); markDirty(true);
    supSaved();
    return at;
  };

  /* ↗ の飛び先だけを貼り替える。
     v1.16.3: ここで renderSupAll() を呼ぶと、面ごと作り直してしまい、
     amazonURL → 楽天URL と続けて打っているときに打ちかけが消える。 */
  const repaintGo = (el, url) => {
    const a = el.closest(".sa-urlbox")?.querySelector(".sa-go");
    if (!a) return;
    const nx = document.createElement(url ? "a" : "span");
    nx.className = "sa-go" + (url ? "" : " off");
    nx.textContent = "↗";
    if (url) { nx.href = url; nx.target = "_blank"; nx.rel = "noopener noreferrer"; nx.title = url; }
    else nx.title = "URLがありません";
    a.replaceWith(nx);
  };

  box.querySelectorAll("[data-af]").forEach((el) => {
    el.onchange = () => {
      const f = el.dataset.af;
      let v = el.value.trim();
      if (f === "urlRakuten")  { v = cleanRakutenUrl(v); el.value = v; }
      /* 楽天のランキングURLは、狩り場側と同じく「週間」に寄せる（v1.16.4） */
      if (f === "rankRakuten") { v = toWeeklyRanking(cleanRakutenUrl(v)); el.value = v; }
      const at = write(f, v);
      if (!at) return;
      if (f === "rankAmazon" || f === "rankRakuten") {
        const side = f === "rankAmazon" ? "amazon" : "rakuten";
        const nf   = f === "rankAmazon" ? "rankNameAmazon" : "rankNameRakuten";
        repaintGo(el, v || inheritOf(at, f));
        const gb = box.querySelector(`.sa-genre-btn[data-genre="${side}"]`);
        if (gb) gb.disabled = !(v || inheritOf(at, f));
        /* URLを入れたのに名前が空なら、裏で取りにいく（取れなくても黙っている） */
        if (v && !at.p[nf]) fetchRankName(side, true);
        return;
      }
      if (f === "rankNameAmazon" || f === "rankNameRakuten") return;   // 名前は打った値をそのまま
      /* URLを入れ替えたら、画像も取り直す・リンクも貼り直す */
      if (f === "urlAmazon" || f === "urlRakuten") {
        const side = f === "urlAmazon" ? "amazon" : "rakuten";
        const sd = PSIDE(side);
        if (v && !at.p[sd.img] && !at.draft) fetchPickImage(at.sec, at.it.id, at.p.id, side);
        repaintGo(el, v);
        const rb = box.querySelector(".sa-refetch");
        if (rb) rb.disabled = !at.p[PSIDE(rb.dataset.side).url];
      }
      if (f === "orderUrl") {
        repaintGo(el, orderLink(v));
        const nb = box.querySelector(".sa-ordno");
        if (nb) nb.innerHTML = orderNoHtml(v, at.p);
      }
      if (f === "title" || f === "addedAt") paintSupHead();
    };
  });

  /* 下の置き場（v1.19.0で複数に対応）。
     idx を渡せばその1枚を差し替え、渡さなければ（-1）いちばん下に足す。 */
  const putImage = async (side, url, idx = -1) => {
    const at = supAt();
    if (!at || !url) return;
    const f = PSIDE(side).img;
    const list = imgListOf(at.p, side);
    if (idx >= 0 && idx < list.length) list[idx] = url;
    else if (list.length > MORE_MAX(f)) { toast(`${PSIDE(side).label}の画像は${MORE_MAX(f) + 1}枚までです`, true); return; }
    else list.push(url);
    const before = list.join("\n");
    setUrlList(at.p, f, list);
    const after = imgListOf(at.p, side);
    supImgSide = side;                                   // 入れたほうをメインにする
    supImgAt[side] = Math.max(0, after.indexOf(url));    // 入れた1枚を大きく出す
    if (after.join("\n") !== before && after.length < list.length) toast("同じ画像はまとめました");
    if (!at.draft) { at.it.updatedAt = nowIso(); persistLocal(); markDirty(true); supSaved(); }
    renderSupAll();
  };
  /* ドロップ先の番号。番号つきの枠はその1枚、＋枠は足す（-1）、上の大きい絵はいま出している1枚 */
  const slotIdx = (el) => {
    if (el.dataset.imgadd) return -1;
    if (el.dataset.imgidx != null) return Number(el.dataset.imgidx);
    const at = supAt();
    return at ? shownImgIdx(at.p, el.dataset.imgslot) : 0;
  };
  box.querySelectorAll("[data-imgslot]").forEach((el) => {
    const side = el.dataset.imgslot;
    if (el.classList.contains("sa-slot")) {
      const pick = () => {
        if (el.dataset.imgadd) { el.querySelector("[data-imgfile]")?.click(); return; }
        supImgSide = side; supImgAt[side] = Number(el.dataset.imgidx) || 0; renderSupAll();
      };
      el.onclick = (e) => { if (!e.target.closest("[data-imgclear]")) pick(); };
      el.ondblclick = () => { if (!el.dataset.imgadd) el.querySelector("[data-imgfile]")?.click(); };
      el.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } };
    }
    ["dragenter", "dragover"].forEach((ev) => el.addEventListener(ev, (e) => {
      e.preventDefault(); e.stopPropagation(); el.classList.add("drop");
    }));
    ["dragleave", "dragend"].forEach((ev) => el.addEventListener(ev, () => el.classList.remove("drop")));
    el.addEventListener("drop", async (e) => {
      e.preventDefault(); e.stopPropagation();
      el.classList.remove("drop");
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        if (!/^image\//.test(file.type)) { toast("画像ファイルを入れてください", true); return; }
        /* ＋枠には何枚でもまとめて落とせる。番号つきの枠は1枚だけ差し替える */
        const files = el.dataset.imgadd ? [...e.dataTransfer.files].filter((x) => /^image\//.test(x.type))
                                        : [file];
        for (const fl of files) {
          const u = await shrinkImage(fl);
          if (!u) { toast("画像を読めませんでした", true); continue; }
          await putImage(side, u, slotIdx(el));
        }
        return;
      }
      const u = (e.dataTransfer?.getData("text/uri-list") || e.dataTransfer?.getData("text") || "").trim();
      if (u) putImage(side, await takeRefUrl(u), slotIdx(el));
    });
  });
  box.querySelectorAll("[data-imgfile]").forEach((inp) => {
    inp.onchange = async () => {
      const files = [...(inp.files || [])];
      inp.value = "";
      if (!files.length) return;
      const idx = Number(inp.dataset.imgidx ?? -1);
      for (const file of files) {
        const u = await shrinkImage(file);
        if (!u) { toast("画像を読めませんでした", true); continue; }
        await putImage(inp.dataset.imgfile, u, idx);     // 差し替えは1枚目だけ効く
        if (idx >= 0) break;
      }
    };
  });
  box.querySelectorAll("[data-imgclear]").forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      const at = supAt();
      if (!at) return;
      const side = b.dataset.imgclear;
      const f = PSIDE(side).img;
      const list = imgListOf(at.p, side);
      const i = Number(b.dataset.imgidx ?? 0);
      if (!list.length || i < 0 || i >= list.length) return;
      list.splice(i, 1);
      setUrlList(at.p, f, list);
      supImgAt[side] = Math.max(0, Math.min(supImgAt[side] || 0, list.length - 1));
      if (!at.draft) { at.it.updatedAt = nowIso(); persistLocal(); markDirty(true); supSaved(); }
      renderSupAll();
    };
  });
  /* 画像URLの欄（v1.19.0）。いま大きく出している1枚を打ち替える */
  box.querySelectorAll("[data-aimg]").forEach((el) => {
    el.onchange = async () => {
      const at = supAt();
      if (!at) return;
      const side = el.dataset.aimg;
      const v = el.value.trim();
      const i = shownImgIdx(at.p, side);
      const list = imgListOf(at.p, side);
      if (!v) {                                           // 空にしたら、その1枚を外す
        if (!list.length) return;
        list.splice(i, 1);
      } else if (i < list.length) list[i] = await takeRefUrl(v);
      else list.push(await takeRefUrl(v));
      setUrlList(at.p, PSIDE(side).img, list);
      supImgSide = side;
      supImgAt[side] = Math.max(0, Math.min(i, imgListOf(at.p, side).length - 1));
      if (!at.draft) { at.it.updatedAt = nowIso(); persistLocal(); markDirty(true); supSaved(); }
      renderSupAll();
    };
  });

  /* 複数URL（v1.17.0）。打った内容をまとめて書き戻す */
  const writeList = (f) => {
    const at = supAt();
    if (!at) return null;
    const arr = [...box.querySelectorAll(`[data-au="${f}"]`)].map((x) => {
      let v = x.value.trim();
      if (f === "urlRakuten") v = cleanRakutenUrl(v);
      return v;
    });
    const before = urlListOf(at.p, f).join("\n");
    setUrlList(at.p, f, arr);
    if (urlListOf(at.p, f).join("\n") === before) return null;
    if (!at.draft) { at.it.updatedAt = nowIso(); persistLocal(); markDirty(true); supSaved(); }
    return at;
  };
  box.querySelectorAll("[data-au]").forEach((el) => {
    const f = el.dataset.au;
    el.onchange = () => {
      if (f === "urlRakuten") el.value = cleanRakutenUrl(el.value.trim());
      const at = writeList(f);
      /* ↗ の行き先を貼り替える。面ごとは描き直さない（打ちかけが消えるため） */
      repaintGo(el, f === "orderUrl" ? orderLink(el.value.trim()) : el.value.trim());
      if (!at) return;
      if (f === "urlAmazon" || f === "urlRakuten") {
        const side = f === "urlAmazon" ? "amazon" : "rakuten";
        const sd = PSIDE(side);
        if (at.p[f] && !at.p[sd.img] && !at.draft) fetchPickImage(at.sec, at.it.id, at.p.id, side);
        const rb = box.querySelector(".sa-refetch");
        if (rb) rb.disabled = !at.p[PSIDE(rb.dataset.side).url];
        const rf = side === "amazon" ? "rankAmazon" : "rankRakuten";
        const gb = box.querySelector(`.sa-genre-btn[data-genre="${side}"]`);
        if (gb) gb.disabled = !(at.p[rf] || inheritOf(at, rf));
      }
      if (f === "orderUrl") {
        const nb = box.querySelector(".sa-ordno");
        if (nb) nb.innerHTML = orderNoHtml(at.p.orderUrl, at.p);
      }
    };
  });
  box.querySelectorAll("[data-auadd]").forEach((b) => {
    b.onclick = () => {
      const f = b.dataset.auadd;
      writeList(f);
      const at = supAt();
      if (!at) return;
      /* 1件目がまだ空なら、新しい行を足さずにそこへ打ってもらう */
      if (!at.p[f]) { box.querySelector(`[data-au="${f}"]`)?.focus(); return; }
      at.p[MORE_OF[f]] = [...(at.p[MORE_OF[f]] || []), ""];
      renderSupAll();
      setTimeout(() => {
        const rows = $("supAll").querySelectorAll(`[data-au="${f}"]`);
        rows[rows.length - 1]?.focus();
      }, 30);
    };
  });
  box.querySelectorAll("[data-aux]").forEach((b) => {
    b.onclick = () => {
      const f = b.dataset.aux, i = Number(b.dataset.ai);
      const at = supAt();
      if (!at) return;
      const cur = [...box.querySelectorAll(`[data-au="${f}"]`)].map((x) => x.value.trim());
      cur.splice(i, 1);
      setUrlList(at.p, f, cur);
      if (!at.draft) { at.it.updatedAt = nowIso(); persistLocal(); markDirty(true); supSaved(); }
      renderSupAll();
    };
  });

  /* 出所を選び直す（v1.18.0） */
  const secSel = box.querySelector(".sa-srcsec");
  const itemSel = box.querySelector(".sa-srcitem");
  const applySrc = (toSec, toItem) => {
    const at = supAt();
    if (!at) return;
    if (at.draft) {
      supDraftTo = toSec === DIRECT_SEC ? null : { sec: toSec, itemId: toItem };
      renderSupAll();
      return;
    }
    const next = movePickTo(supKey, toSec, toItem);
    if (!next) { renderSupAll(); return; }
    supKey = next;
    supSaved();
    toast(`出所を「${SEC(toSec).label}」に移しました`);
    renderAll();                       // 表の出所・色線・絞り込みも変わる
    renderSupAll();
  };
  if (secSel) {
    secSel.onchange = () => {
      const sec = secSel.value;
      if (sec === DIRECT_SEC) { applySrc(sec, ""); return; }
      const list = srcItemsOf(sec);
      if (!list.length) { toast(`${SEC(sec).label} にはまだ行がありません`, true); renderSupAll(); return; }
      /* URLから割り出せた店があれば、それを選んでおく（v1.18.1） */
      const keys = pickShopKeys(supAt().p);
      const best = list.find((x) => keys.size > 0 && keys.has(itemShopKey(x))) || list[0];
      applySrc(sec, best.id);
    };
  }
  if (itemSel) {
    itemSel.onchange = () => {
      if (!itemSel.value) return;
      applySrc(secSel.value, itemSel.value);
    };
  }

  box.querySelectorAll(".sa-refetch").forEach((b) => {
    b.onclick = () => {
      const at = supAt();
      if (!at || at.draft) { toast("先に追加してから取り直せます", true); return; }
      fetchPickImage(at.sec, at.it.id, at.p.id, b.dataset.side);
      toast("画像を取りにいきます");
      setTimeout(() => { if (supPane === "all") renderSupAll(); }, 1800);
    };
  });

  /* 仕入れ先を1件足す */
  const addSup = () => {
    const inp = box.querySelector(".sa-supadd");
    const u = (inp?.value || "").trim();
    if (!u) return;
    const at = supAt();
    if (!at) return;
    const list = supList(at.p).filter((o) => o.url);
    list.push({ url: u, img: "", memo: "", st: stList(SUP_ST_KEY)[0].v });
    at.p.suppliers = list;
    at.p.urlSupplier = supUrls(list);
    /* v1.16.3【重要】閉じるときの supCommit() は「形状画像・仕入れ先」の面（#supRows）を
       読んで書き戻す。向こうを更新しておかないと、ここで足したぶんが上書きで消える。 */
    renderSupRows(list);
    if (!at.draft) { at.it.updatedAt = nowIso(); persistLocal(); markDirty(true); supSaved(); }
    renderSupAll();
    setTimeout(() => $("supAll").querySelector(".sa-supadd")?.focus(), 30);
  };
  /* 仕入れ先1件ごとの状態（v1.20.0）。基本情報の面からも選べる */
  box.querySelectorAll("[data-asupst]").forEach((b) => {
    b.onclick = () => {
      const at = supAt();
      if (!at) return;
      const i = Number(b.dataset.asupst);
      openStMenu(b, stList(SUP_ST_KEY), b.dataset.v || "", (v) => {
        const list = supList(at.p).filter((o) => o.url);
        if (!list[i]) return;
        list[i].st = v;
        at.p.suppliers = list;
        at.p.urlSupplier = supUrls(list);
        renderSupRows(list);            // もう片方の面も必ず揃える（v1.16.3の決まりごと）
        if (!at.draft) { at.it.updatedAt = nowIso(); persistLocal(); markDirty(true); supSaved(); }
        renderSupAll();
      });
    };
  });
  box.querySelector(".sa-supbtn")?.addEventListener("click", addSup);
  box.querySelector(".sa-supadd")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); addSup(); }
  });

  box.querySelectorAll(".sa-genre-btn").forEach((b) => {
    b.onclick = () => fetchRankName(b.dataset.genre, false);
  });

  box.querySelector(".sa-toref")?.addEventListener("click", () => setSupPane("ref"));

  /* 状態は表と同じ選び方。赤→買付不可の連動もそのまま効かせる */
  box.querySelectorAll("[data-asts]").forEach((btn) => {
    const field = btn.dataset.asts;
    btn.onclick = () => {
      const at0 = supAt();
      if (!at0) return;
      openStMenu(btn, stList(field), pickVal(at0.p, field), (v) => {
        const at = supAt();
        if (!at) return;
        if (pickVal(at.p, field) === v) return;
        setPickVal(at.p, field, v);
        const auto = field === "rival" ? autoBuyFromRival(at.p) : null;
        if (!at.draft) {
          at.it.updatedAt = nowIso();
          holdSave = true;                               // 押してもらうまでプッシュしない（v1.6.4）
          persistLocal(); markDirty(true);
          supSaved();
        }
        if (auto) toast(`買付を「${auto.label}」にしました`);
        renderSupAll();
      });
    };
  });
}

/* 左上に、その商品の検索キーワードと両モールのURLを出す（v1.1.0） */
function paintSupHead() {
  const box = $("supHead");
  const at = supKey ? locatePick(supKey) : null;
  if (!at) { box.hidden = true; box.innerHTML = ""; return; }
  const p = at.p;
  const chip = (label, url, cls) => url
    ? `<a class="sup-h-chip ${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer"
         title="${esc(url)}">${label} ↗</a>`
    : `<span class="sup-h-chip off">${label} なし</span>`;
  box.hidden = false;
  box.innerHTML = `
    <div class="sup-h-ttl" title="${esc(p.title || "")}">${esc(p.title || "（商品名なし）")}</div>
    <div class="sup-h-row">
      ${chip("amazon", p.urlAmazon, "amz")}
      ${chip("楽天", p.urlRakuten, "rak")}
      <span class="sup-h-date">${esc(p.addedAt || "")}</span>
    </div>`;
}
function closeSupModal() {
  closeStMenu();
  commitSupAll();                            // 基本情報の面で打ちかけたぶんも拾う（v1.16.0）
  supCommit(true);                           // 打ちかけのぶんを確実に書いてから閉じる
  /* 基本情報の面では画像・URL・状態まで触れるので、必ず表を描き直す（v1.16.0） */
  const redraw = !supTarget || supPane === "all" || Boolean(supDraft);
  $("supModal").hidden = true;
  supTarget = null; supDirty = false; supKey = null; supDraft = null; supDraftTo = null; supPane = "all";
  if (redraw) renderAll();
}
/* 作りかけを捨てるとき、何か打っていたら一度きく（v1.16.2） */
function cancelDraft() {
  commitSupAll();
  supCommit(true);
  const d = supDraft;
  const typed = d && (d.title || d.urlAmazon || d.urlRakuten || d.urlSupplier ||
                      d.memo || d.sales30 || d.orderUrl || d.refImage);
  if (typed && !confirm("入力した内容を捨てて、この窓を閉じます。よろしいですか？")) return false;
  supDraft = null;
  closeSupModal();
  return true;
}
/* 基本情報の面で、欄から離れないまま閉じられたときの取りこぼしを拾う（v1.16.0） */
function commitSupAll() {
  if (supPane !== "all" || !supHasPick()) return;
  const el = document.activeElement;
  if (el && $("supAll").contains(el) && el.dataset?.af) el.dispatchEvent(new Event("change"));
}

/* ---------- 楽天ランキングURLを「週間」に揃える（v1.10.0） ----------
   ranking.rakuten.co.jp/<期間>/<ジャンルID>/ という作り。
   デイリーやリアルタイムを貼られても週間に寄せる。
   寄せられないもの（weekly・genre・そもそも別のサイト・URLとして読めない）はそのまま通す。 */
const RAKU_PERIODS = ["daily", "realtime", "monthly", "hourly", "yearly", "weekly"];
function toWeeklyRanking(u) {
  const t = String(u || "").trim();
  if (!t) return t;
  let x;
  try { x = new URL(t); } catch { return t; }                 // URLとして読めない → そのまま
  if (x.hostname.replace(/^www\./i, "").toLowerCase() !== "ranking.rakuten.co.jp") return t;
  const seg = x.pathname.split("/").filter(Boolean);
  if (!seg.length) return t;
  const cur = seg[0].toLowerCase();
  if (!RAKU_PERIODS.includes(cur) || cur === "weekly") return t;   // 期間じゃない/もう週間
  seg[0] = "weekly";
  x.pathname = "/" + seg.join("/") + (x.pathname.endsWith("/") ? "/" : "");
  return x.toString();
}
/* 楽天のURLに付く「どこから来たか」の記録用パラメータを落とす（v1.13.2）。
   l-id / s-id などは、コピーした場所によって中身が変わる。付いたままだと
   同じ商品なのに別のURLに見え、リンクも長くて確かめにくい。商品ページには要らない。 */
const RAKU_JUNK = ["l-id", "s-id", "scid", "rafcid", "trflg", "iasid", "bc_uid", "sc_i", "sc_e", "sc_out"];
function cleanRakutenUrl(u) {
  const t = String(u || "").trim();
  if (!/^https?:\/\/[^/]*\.?rakuten\.co\.jp/i.test(t)) return t;   // 楽天以外は触らない
  let x;
  try { x = new URL(t); } catch { return t; }                       // 読めないものも触らない
  RAKU_JUNK.forEach((k) => x.searchParams.delete(k));
  return x.toString().replace(/\?$/, "");
}

/* そのタブの、その項目に効かせるか */
function weeklyFix(secKey, field, v) {
  if (field !== "urlRakuten") return v;
  const cleaned = cleanRakutenUrl(v);                              // どのタブでも記録用は落とす
  return SEC(secKey)?.rakuWeekly ? toWeeklyRanking(cleaned) : cleaned;
}
/* 商品（pick）側の楽天URLにも同じ掃除をかける */
const cleanPickUrl = (field, v) => (field === "urlRakuten" ? cleanRakutenUrl(v) : v);

/* ---------- ラクマート（中国輸入の代行）へ渡す（v1.7.0） ----------
   向こうは 1688 の商品ID（offer ID）を受け取ると、その商品のページを出す。
   IDが拾えないURL（タオバオ等）は、向こうの検索にURLごと渡す。
   先方の作りが変わっても追えるよう、形は⚙️設定で差し替えられる。
   {id} … 1688の商品ID / {url} … 仕入れ先URLそのもの（どちらもURLエンコード済み） */
const RAKU_ITEM_DEF   = "https://www.rakumart.com/ProductDetails?goods_id={id}&fromPlatform=1688";
const RAKU_SEARCH_DEF = "https://www.rakumart.com/CommoditySearch?keyword={url}";
/* 注文URL欄に注文番号だけを入れても飛べるようにする（v1.13.1）。
   例: 2026122413273982-2147 → https://www.rakumart.com/OrderDetails?order_sn=2026122413273982-2147 */
const RAKU_ORDER_DEF  = "https://www.rakumart.com/OrderDetails?order_sn={sn}";
/* 注文番号らしい形（数字と、あれば -数字）。URLや日本語は通さない */
const isOrderNo = (v) => /^[0-9]{6,}(-[0-9]+)?$/.test(String(v || "").trim());

/* 注文番号の扱い（v1.14.3）
     持っておく値 … 打たれたまま（2026122314310385-2147）
     飛び先       … そのフルの値を order_sn に入れる
     画面の表示   … ハイフン以降を落として短く（2026122314310385）
     まとまりの判定 … 短いほうで見る（枝番ちがいは同じ注文）
   URLで貼られたときは order_sn から拾う。 */
function orderFullOf(v) {
  const t = String(v || "").trim();
  if (!t) return "";
  if (/^https?:\/\//i.test(t)) {
    try { return new URL(t).searchParams.get("order_sn") || ""; } catch { return ""; }
  }
  return isOrderNo(t) ? t : "";
}
const orderNoOf    = (v) => orderFullOf(v).split("-")[0];     // 枝番を落とした、まとまりの番号
const orderShown   = (v) => {                                  // 欄に出す文字
  const t = String(v || "").trim();
  return /^https?:\/\//i.test(t) ? t : (orderNoOf(t) || t);
};
/* 先頭8桁が注文日（20261224）。同じ日の注文に同じ色を当てるのに使う */
const orderDay = (v) => (orderNoOf(v).match(/^(\d{8})/) || [])[1] || "";

function orderLink(v) {
  const t = String(v || "").trim();
  if (!t) return "";
  const full = orderFullOf(t);                            // 枝番まで含めたフルの番号で飛ぶ
  if (full) return (cfg.rakuOrder || RAKU_ORDER_DEF).replace(/\{sn\}/g, encodeURIComponent(full));
  if (/^https?:\/\//i.test(t)) return t;                 // ラクマート以外のURLはそのまま
  return "";
}

/* 同じ注文番号がいくつ在るか。描くたびに数え直す */
let orderCount = new Map();
function buildOrderIndex() {
  const m = new Map();
  for (const r of allPicks()) {
    /* v1.18.3: 1つの商品に複数のラクマートURLを持てるので、全部数える */
    for (const v of urlListOf(r.p, "orderUrl")) {
      const no = orderNoOf(v);
      if (no) m.set(no, (m.get(no) || 0) + 1);
    }
  }
  orderCount = m;
}
/* 同じ日の注文は同じ色。日付から決めるので、並び替えても色は動かない */
const ORDER_COLORS = ["#2a7fd4", "#1f9d6b", "#c2762a", "#8a5ad6", "#c0392b", "#0e8a97", "#b0417a", "#6b7b1f"];
function orderColor(v) {
  const d = orderDay(v);
  if (!d) return "";
  let h = 0;
  for (let i = 0; i < d.length; i++) h = (h * 31 + d.charCodeAt(i)) % 100000;
  return ORDER_COLORS[h % ORDER_COLORS.length];
}

function offerId1688(u) {
  const m = String(u || "").match(/1688\.com\/offer\/(\d+)/i);
  return m ? m[1] : "";
}
function rakuUrl(u) {
  const t = String(u || "").trim();
  if (!t) return "";
  const id  = offerId1688(t);
  const tpl = id ? (cfg.rakuItem || RAKU_ITEM_DEF) : (cfg.rakuSearch || RAKU_SEARCH_DEF);
  return tpl.replace(/\{id\}/g, encodeURIComponent(id))
            .replace(/\{url\}/g, encodeURIComponent(t));
}

/* 設定画面の「試してみる」。いま入っている形で、どこへ飛ぶかを出す */
function rakuTry() {
  const out = $("cRakuOut"); if (!out) return;
  const u = $("cRakuTry").value.trim();
  if (!u) { out.textContent = "—"; return; }
  if (isOrderNo(u)) {                       // 注文番号を入れられたとき
    out.textContent = `注文番号 ${u} → ` +
      $("cRakuOrder").value.trim().replace(/\{sn\}/g, encodeURIComponent(u));
    return;
  }
  const id  = offerId1688(u);
  const tpl = id ? $("cRakuItem").value.trim() : $("cRakuSearch").value.trim();
  const to  = tpl.replace(/\{id\}/g, encodeURIComponent(id)).replace(/\{url\}/g, encodeURIComponent(u));
  out.textContent = (id ? `商品ID ${id} → ` : "商品IDが読めないので検索へ → ") + to;
}

/* 1行ぶん。左に商品画像の四角、右にURLと画像URL */
const supThumb = (o) => o.img
  ? `<img src="${esc(o.img)}" alt="" loading="lazy"
       onerror="this.onerror=null;this.closest('.sup-img').classList.add('ng');this.remove()">`
  : `<span class="sup-img-none">画像</span>`;

function renderSupRows(list) {
  $("supRows").innerHTML = list.map((o, i) => `
    <div class="sup-row" data-i="${i}">
      <div class="sup-ord">
        <span class="sup-no">${i + 1}</span>
        <button type="button" class="sup-mv" data-mv="up"   ${i === 0 ? "disabled" : ""} title="1つ上へ">↑</button>
        <button type="button" class="sup-mv" data-mv="down" ${i === list.length - 1 ? "disabled" : ""} title="1つ下へ">↓</button>
      </div>
      <div class="sup-img">${supThumb(o)}</div>
      <div class="sup-fields">
        <div class="sup-urlrow">
          <input class="input-sm sup-in" type="url" value="${esc(o.url)}" placeholder="https://…（仕入れ先のページ）">
          <a class="sup-open${o.url ? "" : " off"}" href="${esc(o.url || "#")}" target="_blank"
             rel="noopener noreferrer" title="このページを開く">↗ 開く</a>
          <a class="sup-raku${rakuUrl(o.url) ? "" : " off"}" href="${esc(rakuUrl(o.url) || "#")}"
             target="_blank" rel="noopener noreferrer"
             title="ラクマートでこの商品を開く">🛒 ラクマート</a>
        </div>
        <div class="sup-strow">
          ${stButton(stList(SUP_ST_KEY), o.st || "",
                     `data-supst="${esc(String(i))}" data-v="${esc(o.st || "")}"`, "sup-st")}
          <span class="sup-st-note">${esc(stTitle(SUP_ST_KEY))}</span>
        </div>
        <div class="sup-imgrow">
          <input class="input-sm sup-img-in" type="url" value="${esc(o.img)}" placeholder="画像URL（自動で取れないときはここに貼る）">
          <button type="button" class="btn btn-ghost btn-xs sup-get" title="このURLのページから画像を取り直す">⟳ 画像</button>
        </div>
      </div>
      <textarea class="sup-memo" placeholder="メモ（価格・MOQ・担当者など）">${esc(o.memo || "")}</textarea>
      <button type="button" class="icon-btn sup-del" title="この行を消す">✕</button>
    </div>`).join("") +
    /* 次の行が出てくる場所にボタンを置く（目の動きが自然になるようユーザー指定。v1.0.2） */
    `<button type="button" class="sup-add-here" id="supAddHere">＋ 行を足す</button>`;
  $("supRows").querySelector("#supAddHere").onclick = addSupRow;

  $("supRows").querySelectorAll(".sup-row").forEach((row, i) => {
    const urlIn = row.querySelector(".sup-in");
    const imgIn = row.querySelector(".sup-img-in");

    row.querySelectorAll(".sup-mv").forEach((mb) => {
      mb.onclick = () => {
        const now = supValues();
        const j = mb.dataset.mv === "up" ? i - 1 : i + 1;
        if (j < 0 || j >= now.length) return;
        [now[i], now[j]] = [now[j], now[i]];
        /* v1.20.1: 段（買付確定 / 選択前 / スキップ）をまたぐ入れ替えは元に戻る。
           黙って戻ると何が起きたのか分からないので、ひとこと出す */
        if (supRank(now[i].st) !== supRank(now[j].st))
          toast(`「${stList(SUP_ST_KEY).find((o) => o.v === (now[j].st ?? ""))?.label || ""}」は、この並びのままです`);
        supDirty = true;
        renderSupRows(now);
        supCommit(true);
        $("supRows").querySelectorAll(".sup-row")[j]?.querySelector(`[data-mv="${mb.dataset.mv}"]`)?.focus();
      };
    });
    /* 状態のボタン（v1.20.0）。押すとその場で選べる。選んだら控えて書き戻す */
    const stBtn = row.querySelector("[data-supst]");
    if (stBtn) stBtn.onclick = () => {
      const list = stList(SUP_ST_KEY);
      openStMenu(stBtn, list, stBtn.dataset.v || "", (v) => {
        stBtn.dataset.v = v;
        supDirty = true;
        renderSupRows([...supValues()].sort(bySupSt));   // v1.20.1 決めたものが1件目へ上がる
        supCommit(true);
      });
    };
    row.querySelector(".sup-del").onclick = () => {
      const now = supValues();
      if (now[i]?.url && !confirm(`${i + 1}件目のURLを消します。よろしいですか？\n\n${now[i].url}`)) return;
      now.splice(i, 1);
      supDirty = true;
      renderSupRows(now.length ? now : [{ url: "", img: "", memo: "", st: "" }]);
      supCommit(true);
    };
    const openA = row.querySelector(".sup-open");
    const rakuA = row.querySelector(".sup-raku");
    const syncOpen = () => {
      const u = urlIn.value.trim();
      openA.href = u || "#";
      openA.classList.toggle("off", !u);
      const r = rakuUrl(u);                      // ラクマートの行き先も一緒に追従（v1.7.0）
      rakuA.href = r || "#";
      rakuA.classList.toggle("off", !r);
      rakuA.title = !u ? "先に仕入れ先URLを入れてください"
        : offerId1688(u) ? `ラクマートで開く（1688の商品ID ${offerId1688(u)}）`
        : "1688の商品IDが読めないので、ラクマートの検索にURLを渡します";
    };
    urlIn.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); addSupRow(); } };
    urlIn.oninput = () => { supDirty = true; supCount(); syncOpen(); supCommit(); };
    openA.onclick = (e) => { if (openA.classList.contains("off")) e.preventDefault(); };
    rakuA.onclick = (e) => { if (rakuA.classList.contains("off")) e.preventDefault(); };
    row.querySelector(".sup-memo").oninput = () => { supDirty = true; supCommit(); };
    imgIn.oninput = () => { supDirty = true; paintSupThumb(row); supCommit(); };
    /* URLを入れて離れたら、画像が空のときだけ裏で取りにいく */
    urlIn.onchange = () => { supDirty = true; supCommit(true); if (!imgIn.value.trim()) fetchSupImage(row); };
    row.querySelector(".sup-get").onclick = () => fetchSupImage(row, true);
  });
  supCount();
}
const supCount = () => { $("supCnt").textContent = `${supValues().filter((o) => o.url).length} 件`; };

function paintSupThumb(row) {
  const o = { url: row.querySelector(".sup-in").value.trim(), img: row.querySelector(".sup-img-in").value.trim() };
  const box = row.querySelector(".sup-img");
  box.classList.remove("ng", "busy");
  box.innerHTML = supThumb(o);
}

/* 仕入れ先ページ（アリババ等）から主画像を取る。取れなければ何もしない */
async function fetchSupImage(row, force) {
  const urlIn = row.querySelector(".sup-in");
  const imgIn = row.querySelector(".sup-img-in");
  const box   = row.querySelector(".sup-img");
  const url = urlIn.value.trim();
  if (!url) return;
  if (!force && imgIn.value.trim()) return;
  box.classList.remove("ng"); box.classList.add("busy");
  box.innerHTML = `<span class="sup-img-none">取得中</span>`;
  let found = "";
  try { found = await guessImage(url); } catch { found = ""; }
  if (!row.isConnected) return;                 // 閉じた・描き直した
  box.classList.remove("busy");
  if (found) { imgIn.value = found; supDirty = true; supCommit(true); }
  paintSupThumb(row);
  if (!found && force) toast("画像が見つかりませんでした。画像URLを貼ってください", true);
}

const supValues = () => [...$("supRows").querySelectorAll(".sup-row")].map((r) => ({
  url:  r.querySelector(".sup-in").value.trim(),
  img:  r.querySelector(".sup-img-in").value.trim(),
  memo: r.querySelector(".sup-memo").value.trim(),
  st:   r.querySelector("[data-supst]")?.dataset.v || "",   // v1.20.0
}));

function addSupRow() {
  supDirty = true;
  renderSupRows([...supValues(), { url: "", img: "", memo: "", st: "" }]);
  const all = $("supRows").querySelectorAll(".sup-in");
  all[all.length - 1]?.focus();
}

/* 「閉じる」。入力のたびに保存してあるので、ここでは残りを書いて閉じるだけ */
function applySupModal() { closeSupModal(); }

/* 一覧の「複数 N」を押したとき。全部をリンクで出すだけ */
let urlMenuClose = null;
function closeUrlMenu() { if (urlMenuClose) urlMenuClose(); }
function openUrlMenu(btn) {
  closeUrlMenu();
  let list = [];
  try { list = normSuppliers(JSON.parse(btn.dataset.urlmore || "[]")); } catch { list = []; }
  const box = $("urlMenu");
  /* v1.17.0: 仕入れ先だけでなく、amazon／楽天／ラクマートの複数URLでも使う */
  const ttl = btn.dataset.urltitle || "仕入れ先";
  box.innerHTML = `<div class="dup-hd">${esc(ttl)}　<b>${list.length}</b> 件</div>` +
    list.map((o, i) => `<a class="dup-row" href="${esc(o.url)}" target="_blank" rel="noopener noreferrer">
      <span class="sup-no">${i + 1}</span>
      <span class="sup-img sm">${o.img
        ? `<img src="${esc(o.img)}" alt="" loading="lazy" onerror="this.remove()">`
        : `<span class="sup-img-none">画像</span>`}</span>
      <span class="dup-main"><span class="dup-ttl">${esc(prettyUrl(o.url, 48))}</span>
      <span class="dup-sub">${esc(o.memo || o.url)}</span></span>
      <span class="dup-go">開く →</span></a>`).join("");
  box.hidden = false;
  const r = btn.getBoundingClientRect();
  const h = box.offsetHeight, w = box.offsetWidth;
  const below = window.innerHeight - r.bottom;
  box.style.top  = (below >= h + 8 || r.top < h + 8 ? r.bottom + 4 : r.top - h - 4) + "px";
  box.style.left = Math.max(6, Math.min(window.innerWidth - w - 6, r.left - 10)) + "px";
  btn.classList.add("dup-open");
  const away = (e) => { if (!box.contains(e.target) && e.target !== btn) closeUrlMenu(); };
  const esc2 = (e) => { if (e.key === "Escape") closeUrlMenu(); };
  setTimeout(() => document.addEventListener("mousedown", away), 0);
  document.addEventListener("keydown", esc2);
  window.addEventListener("scroll", closeUrlMenu, true);
  window.addEventListener("resize", closeUrlMenu);
  urlMenuClose = () => {
    box.hidden = true; btn.classList.remove("dup-open");
    document.removeEventListener("mousedown", away);
    document.removeEventListener("keydown", esc2);
    window.removeEventListener("scroll", closeUrlMenu, true);
    window.removeEventListener("resize", closeUrlMenu);
    urlMenuClose = null;
  };
}

/* ---------- 「他あり」を押したときの一覧（v0.96.0） ----------
   同じURLがどこに入っているかを並べて、押すとその行まで飛ぶ。
   「なぜ他ありが出ているのか」をその場で確かめられるようにするのが目的。 */
let dupMenuClose = null;
function closeDupMenu() { if (dupMenuClose) dupMenuClose(); }

function openDupMenu(btn) {
  closeDupMenu();
  const k = btn.dataset.dup;
  const self = btn.dataset.dupself || "";
  const all = urlWhere.get(k) || [];
  /* 自分自身は出さない。「追加した商品」から押したときは写し元が自分なので、そこも省く */
  const list = all.filter((e) => `${e.itemId}|${e.pickId}` !== self);
  const box = $("dupMenu");
  if (!list.length) { toast("同じURLの行が見つかりませんでした"); return; }

  box.innerHTML =
    `<div class="dup-hd">同じURLが入っている場所　<b>${list.length}</b> 件
       <div class="dup-url">${esc(prettyUrl(list[0].url, 64))}</div></div>` +
    list.map((e, i) => `<button type="button" class="dup-row" data-i="${i}">
        <span class="src-side ${SIDE_OF_SEC(e.sec)}">${esc(SEC(e.sec).label)}</span>
        <span class="dup-main">
          <span class="dup-ttl">${esc(e.label)}</span>
          <span class="dup-sub">${esc([e.sub, URL_FIELD_LABEL[e.field] || e.field].filter(Boolean).join("　/　"))}</span>
        </span>
        <span class="dup-go">開く →</span>
      </button>`).join("");
  box.hidden = false;

  const r = btn.getBoundingClientRect();
  const h = box.offsetHeight, w = box.offsetWidth;
  const below = window.innerHeight - r.bottom;
  box.style.top  = (below >= h + 8 || r.top < h + 8 ? r.bottom + 4 : r.top - h - 4) + "px";
  box.style.left = Math.max(6, Math.min(window.innerWidth - w - 6, r.left - 10)) + "px";
  btn.classList.add("dup-open");

  box.querySelectorAll(".dup-row").forEach((b) => {
    b.onclick = (ev) => { ev.stopPropagation(); closeDupMenu(); gotoPlace(list[Number(b.dataset.i)]); };
  });
  const away = (ev) => { if (!box.contains(ev.target) && ev.target !== btn) closeDupMenu(); };
  const esc2 = (ev) => { if (ev.key === "Escape") closeDupMenu(); };
  setTimeout(() => document.addEventListener("mousedown", away), 0);
  document.addEventListener("keydown", esc2);
  window.addEventListener("scroll", closeDupMenu, true);
  window.addEventListener("resize", closeDupMenu);
  dupMenuClose = () => {
    box.hidden = true;
    btn.classList.remove("dup-open");
    document.removeEventListener("mousedown", away);
    document.removeEventListener("keydown", esc2);
    window.removeEventListener("scroll", closeDupMenu, true);
    window.removeEventListener("resize", closeDupMenu);
    dupMenuClose = null;
  };
}

/* 区分バッジの色。巡回タブのキーから引く */
const SIDE_OF_SEC = (sec) => (SIDES.find((x) => x.sec === sec)?.cls || "sd-off");

/* その場所まで飛ぶ。絞り込みが掛かっていると出てこないので外す */
function gotoPlace(e) {
  view = e.sec;
  F().q = ""; F().cat = "*";
  $("q").value = "";
  if (e.pickId) openRows.add(e.itemId);
  renderAll();
  setTimeout(() => {
    const sel = e.pickId ? `[data-pick="${CSS.escape(e.itemId + "|" + e.pickId)}"]`
                         : `tr.r-main[data-item="${CSS.escape(e.itemId)}"]`;
    const row = $("list").querySelector(sel);
    if (!row) { toast("その行が見つかりませんでした", true); return; }
    row.scrollIntoView({ block: "center", behavior: "smooth" });
    row.classList.add("row-flash");
    setTimeout(() => row.classList.remove("row-flash"), 2000);
  }, 60);
}

/* URLがどちら側のものか。判別できなければタブの基準側に寄せる */
function urlSideOf(url, sectionKey) {
  if (isAmazonUrl(url)) return "amazon";
  if (isRakutenUrl(url)) return "rakuten";
  return sideKeyOf(sectionKey);
}
/* その行から見た代表のURL・画像（基準側を先に見る） */
const pickUrl = (p, sec) => sideKeyOf(sec) === "rakuten"
  ? (p.urlRakuten || p.urlAmazon) : (p.urlAmazon || p.urlRakuten);
const pickImg = (p, sec) => sideKeyOf(sec) === "rakuten"
  ? (p.imageRakuten || p.imageAmazon) : (p.imageAmazon || p.imageRakuten);

function imageCandidates(url) {
  const asin = asinOf(url);
  if (!asin) return [];
  /* AsinImageウィジェット。ASINから実際の商品画像へリダイレクトされる。
     アソシエイトのタグが入っているほど確実なので、設定があれば先に試す。 */
  const widget = (host, size, tag) =>
    `https://${host}/widgets/q?_encoding=UTF8&ASIN=${asin}&Format=_SL${size}_` +
    `&ID=AsinImage&MarketPlace=JP&ServiceVersion=20070822&WS=1&tag=${encodeURIComponent(tag)}`;
  const tags = [...new Set([cfg.amazonTag || "", ""])];   // タグ設定済みなら、それ→無しの順
  const widgets = tags.flatMap((t) => [
    widget("ws-fe.amazon-adsystem.com", 500, t),
    widget("ws-na.amazon-adsystem.com", 500, t),
  ]);
  return [
    ...widgets,
    /* 旧来のパターン。書籍・メディアはこちらで取れる */
    `https://m.media-amazon.com/images/P/${asin}.09._SCLZZZZZZZ_.jpg`,
    `https://m.media-amazon.com/images/P/${asin}.01._SCLZZZZZZZ_.jpg`,
    `https://images-na.ssl-images-amazon.com/images/P/${asin}.09.LZZZZZZZ.jpg`,
    `https://images-na.ssl-images-amazon.com/images/P/${asin}.01.LZZZZZZZ.jpg`,
  ];
}

/* 実際に読み込めて、かつプレースホルダ（1x1などの極小画像）でないものだけ採用 */
function probeImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    const done = (ok) => { img.onload = img.onerror = null; resolve(ok ? src : ""); };
    img.onload  = () => done(img.naturalWidth >= 60 && img.naturalHeight >= 60);
    img.onerror = () => done(false);
    setTimeout(() => done(false), 6000);
    img.src = src;
  });
}

/* 楽天ウェブサービス（JSONPなのでGitHub Pagesから直接呼べる） */
const RAKUTEN_EPS = [
  "https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701",   // 現行
  "https://app.rakuten.co.jp/services/api/IchibaItem/Search/20220601",       // 旧（アプリIDのみで通る場合がある）
];
/* 楽天・Amazon以外はページのHTMLを中継サービス越しに読む */
const DEFAULT_PROXIES = [
  "https://r.jina.ai/{url}",
  "https://api.allorigins.win/raw?url={url}",
  "https://api.codetabs.com/v1/proxy/?quest={url}",
  "https://corsproxy.io/?url={url}",
  "https://api.cors.lol/?url={url}",
  "https://thingproxy.freeboard.io/fetch/{url}",
];
const proxyList = () => {
  if (cfg.imgProxy === "-") return [];
  const own = (cfg.imgProxy || "").split(/[\s,]+/).filter((x) => x.includes("{url}"));
  return own.length ? own : DEFAULT_PROXIES;
};

/* item.rakuten.co.jp/{店舗}/{商品番号}/ → itemCode「店舗:商品番号」 */
function rakutenItemCode(url) {
  try {
    const u = new URL(url);
    if (!/(^|\.)item\.rakuten\.co\.jp$/i.test(u.hostname)) return "";
    const seg = u.pathname.split("/").filter(Boolean);
    return seg.length >= 2 ? `${seg[0]}:${seg[1]}` : "";
  } catch { return ""; }
}

/* レスポンスの形（Items/items, Item/item, formatVersion違い）に依存せず値を探す */
function deepFind(obj, keys, depth = 0) {
  if (!obj || typeof obj !== "object" || depth > 6) return null;
  for (const k of keys) if (obj[k] != null) return obj[k];
  for (const v of Array.isArray(obj) ? obj : Object.values(obj)) {
    const hit = deepFind(v, keys, depth + 1);
    if (hit) return hit;
  }
  return null;
}

/* <script>タグでJSONPを1回呼ぶ。失敗・タイムアウトは null */
function jsonp(url, ms = 8000) {
  return new Promise((resolve) => {
    const cb = "kata_cb_" + Math.random().toString(36).slice(2, 9);
    const tag = document.createElement("script");
    let done = false;
    const finish = (v) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      delete window[cb];
      tag.remove();
      resolve(v);
    };
    const timer = setTimeout(() => finish(null), ms);
    window[cb] = finish;
    tag.onerror = () => finish(null);
    tag.src = url + (url.includes("?") ? "&" : "?") + "callback=" + cb;
    document.head.appendChild(tag);
  });
}

/* 楽天のサムネURLは ?_ex=128x128 が付くので、大きい順に候補を作る */
function rakutenVariants(raw) {
  const u = String(raw || "");
  if (!u) return [];
  return [...new Set([
    u.replace(/\?_ex=\d+x\d+/, "?_ex=600x600"),
    u.replace(/\?_ex=\d+x\d+/, ""),
    u,
  ])];
}

async function rakutenImages(url, log = () => {}) {
  const code = rakutenItemCode(url);
  if (!code) { log("楽天", "対象外のURL"); return []; }
  if (!cfg.rakutenAppId) { log("楽天", "アプリID未設定のためスキップ"); return []; }
  log("楽天", `itemCode = ${code}`);

  for (const ep of RAKUTEN_EPS) {
    const q = new URLSearchParams({
      applicationId: cfg.rakutenAppId,
      itemCode: code,
      format: "json",
      hits: "1",
    });
    if (cfg.rakutenAccessKey) q.set("accessKey", cfg.rakutenAccessKey);
    const res = await jsonp(`${ep}?${q}`);
    const host = new URL(ep).hostname;
    if (!res) { log("楽天", `${host} → 応答なし`); continue; }

    const err = deepFind(res, ["error_description", "error"]);
    const arr = deepFind(res, ["mediumImageUrls", "smallImageUrls"]);
    const raw = Array.isArray(arr) ? (arr[0]?.imageUrl || arr[0] || "") : "";
    if (raw) { log("楽天", `${host} → 画像URLあり`); return rakutenVariants(raw); }
    log("楽天", `${host} → ${err ? "エラー: " + err : "画像URLが見つからない"}`);
  }
  return [];
}

/* 商品画像ではないもの（サービス側の既定ロゴ、no image、アイコン類）を弾く。
   メタ情報サービスはページが読めないと汎用ロゴを返してくることがあるため。 */
const JUNK_IMG = new RegExp([
  "d3frv9g52qce38\\.cloudfront\\.net",   // microlink の既定ロゴ置き場
  "/amazondefault/",
  "no[-_]?image", "noimage", "placeholder", "dummy",
  "default[-_]?(image|thumb|logo)",
  "[-_./]logo[-_.]", "_logo\\.", "/logo\\.",
  "sprite", "/favicon",
].join("|"), "i");
function isJunkImage(u) {
  const s = String(u || "");
  if (!s) return true;
  if (/\.svg(\?|$)/i.test(s)) return true;             // 商品写真がSVGで来ることはない
  return JUNK_IMG.test(s);
}

/* AmazonのHTMLやテキストから、商品画像の候補を大きい順に集める。
   中継サービスによってはmarkdown化されて返るので、画像IDだけ拾って自前で大きいURLを組み立てる。 */
function amazonImagesFromHtml(html) {
  const unesc = (v) => String(v || "").replace(/\\u002F/gi, "/").replace(/\\\//g, "/").replace(/\\/g, "");
  const out = [];
  const push = (u, score) => { if (u) out.push({ u: unesc(u), score }); };

  /* 商品ページ本体が持っているメイン画像 */
  for (const re of [/"hiRes"\s*:\s*"(https:[^"]+?)"/gi,
                    /data-old-hires\s*=\s*["'](https:[^"']+?)["']/gi,
                    /"large"\s*:\s*"(https:[^"]+?)"/gi]) {
    for (const m of html.matchAll(re)) push(m[1], 100000);
  }
  /* テキスト中の images/I/ を全部拾う。URLに入っているサイズ指定を目安に順位を付ける */
  for (const m of html.matchAll(/https:(?:\\?\/){2}m\.media-amazon\.com(?:\\?\/)images(?:\\?\/)I(?:\\?\/)([A-Za-z0-9%+-]+)((?:\._[A-Za-z0-9,_-]+)*)\.(jpg|jpeg|png|webp)/gi)) {
    const id = m[1], mod = m[2] || "";
    const size = Math.max(0, ...[...mod.matchAll(/_(?:S[LXY]|U[LXY])(\d{2,4})_/gi)].map((x) => +x[1]));
    push(`https://m.media-amazon.com/images/I/${id}._AC_SL1500_.${m[3]}`, size || 1);
    push(`https://m.media-amazon.com/images/I/${id}.${m[3]}`, (size || 1) - 1);
  }

  const seen = new Set();
  return out.sort((a, b) => b.score - a.score)
    .map((x) => x.u)
    .filter((u) => !seen.has(u) && seen.add(u))
    .slice(0, 10);
}

/* メタ情報サービス（JSONで画像URLを返す）。ページを自前で取れないときの本命 */
const UNFURL_APIS = [
  "https://api.microlink.io/?url={url}&meta=true",
];
async function unfurlImages(url, log = () => {}) {
  for (const tpl of UNFURL_APIS) {
    const via = (() => { try { return new URL(tpl.replace("{url}", "")).hostname; } catch { return tpl; } })();
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      const res = await fetch(tpl.replace("{url}", encodeURIComponent(url)), { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) { log("メタ情報", `${via} → HTTP ${res.status}`); continue; }
      const j = await res.json();
      const raw = [j?.data?.image?.url]
        .filter((x) => typeof x === "string" && /^https?:\/\//i.test(x));
      const cand = raw.filter((x) => !isJunkImage(x));
      if (!cand.length) {
        log("メタ情報", raw.length ? `${via} → 返ってきたのは商品画像ではない（ロゴなど）` : `${via} → 画像なし`);
        continue;
      }
      log("メタ情報", `${via} → 画像URLあり`);
      return cand;
    } catch (e) {
      log("メタ情報", `${via} → ${e.name === "AbortError" ? "タイムアウト" : "つながらない"}`);
    }
  }
  return [];
}

/* 中継サービス経由でページのHTMLを取り、商品画像 / og:image を拾う */
async function ogImages(url, log = () => {}) {
  const list = proxyList();
  if (!list.length) { log("ページ", "中継なしの設定のためスキップ"); return []; }

  for (const tpl of list) {
    const via = (() => { try { return new URL(tpl.replace("{url}", "")).hostname; } catch { return tpl; } })();
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
      const res = await fetch(tpl.replace("{url}", encodeURIComponent(url)), { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) { log("ページ", `${via} → HTTP ${res.status}`); continue; }

      const html = (await res.text()).slice(0, 900000);
      const tags = html.match(/<meta[^>]+>/gi) || [];
      const pick = (key) => {
        const t = tags.find((x) => new RegExp(`(?:property|name)\\s*=\\s*["']${key}["']`, "i").test(x));
        return t ? (t.match(/content\s*=\s*["']([^"']+)["']/i)?.[1] || "") : "";
      };
      const found = [
        ...(isAmazonUrl(url) ? amazonImagesFromHtml(html) : []),   // Amazonはページ内の商品画像を直接探す
        pick("og:image:secure_url"), pick("og:image"),
        pick("twitter:image"), pick("twitter:image:src"),
      ].filter(Boolean).map((src) => {
        src = src.replace(/&amp;/g, "&").trim();
        if (src.startsWith("//")) return "https:" + src;
        if (src.startsWith("/")) { try { return new URL(src, url).href; } catch { return ""; } }
        return src;
      }).filter((x) => /^https?:\/\//i.test(x) && !isJunkImage(x));

      if (!found.length) { log("ページ", `${via} → 取れたが商品画像が見つからない`); continue; }
      log("ページ", `${via} → 画像候補 ${new Set(found).size} 件`);
      return [...new Set(found)];
    } catch (e) {
      log("ページ", `${via} → ${e.name === "AbortError" ? "タイムアウト" : "つながらない"}`);
    }
  }
  return [];
}

/* ---------- 楽天のページからジャンル名（パンくず）を取る ----------
   ブラウザから楽天は直接読めないので、画像取得と同じ中継サービス越しに読む。
   中継が詰まると取れないことがあるので、取れなかったときは黙って何もしない（手入力はいつでもできる）。 */
const GENRE_DROP = /^(楽天市場トップ|楽天市場|ランキングトップ|ランキング|デイリーランキング|リアルタイムランキング|トップ|ホーム|home|top|rakuten)$/i;
const genreClean = (arr) => arr
  .map((t) => String(t || "").replace(/\s+/g, " ").trim())
  .filter((t) => t && t.length < 40 && !GENRE_DROP.test(t))
  .filter((t, i, a) => a.indexOf(t) === i);
/* 「【楽天市場】家電 | 人気・おすすめランキング…」→「家電」 */
function genreFromTitle(t) {
  let x = String(t || "").replace(/\s+/g, " ").trim();
  if (!x) return "";
  x = x.replace(/^【[^】]*】\s*/, "").split(/[|｜]/)[0].trim();
  x = x.replace(/(の)?(売れ筋|人気)?ランキング$/, "").trim();
  return GENRE_DROP.test(x) ? "" : x.slice(0, 60);
}
/* 取ってきた中身（HTMLでも r.jina.ai の素のテキストでも）からジャンル名を組み立てる */
function genreFromPage(txt) {
  /* 1) 構造化データ */
  for (const m of txt.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const list = [].concat(JSON.parse(m[1].trim()));
      for (const o of list) {
        if (o && o["@type"] === "BreadcrumbList" && Array.isArray(o.itemListElement)) {
          const names = genreClean(o.itemListElement.map((x) => x?.name || x?.item?.name || ""));
          if (names.length) return names.join(" > ");
        }
      }
    } catch { /* noop */ }
  }
  /* 2) HTMLのパンくず */
  if (/<\/(html|body|nav|div)>/i.test(txt)) {
    try {
      const doc = new DOMParser().parseFromString(txt, "text/html");
      const sel = '[class*="readcrumb"],[id*="readcrumb"],[class*="ankuzu"],[class*="pan-kuzu"],nav[aria-label*="パンくず"]';
      for (const el of doc.querySelectorAll(sel)) {
        const names = genreClean([...el.querySelectorAll("a")].map((x) => x.textContent));
        if (names.length) return names.join(" > ");
      }
      const t = genreFromTitle(doc.querySelector("h1")?.textContent) ||
                genreFromTitle(doc.querySelector("title")?.textContent);
      if (t) return t;
    } catch { /* noop */ }
  }
  /* 3) 素のテキスト（r.jina.ai はマークダウンで返ってくる） */
  const line = txt.split(/\n+/).find((l) => l.includes("楽天市場トップ") && /[>›»]/.test(l));
  if (line) {
    const names = genreClean(line.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").split(/[>›»]/));
    if (names.length) return names.join(" > ");
  }
  const tt = (txt.match(/^Title:\s*(.+)$/mi) || txt.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "";
  return genreFromTitle(tt);
}
/* Amazonのパンくず（#wayfinding-breadcrumbs_feature_div）。無ければタイトルから */
function amazonGenreFromHtml(txt) {
  try {
    const doc = new DOMParser().parseFromString(txt, "text/html");
    const box = doc.querySelector("#wayfinding-breadcrumbs_feature_div, .a-breadcrumb, #nav-subnav");
    if (box) {
      const names = genreClean([...box.querySelectorAll("a")].map((x) => x.textContent));
      if (names.length) return names.join(" > ");
    }
  } catch { /* noop */ }
  /* 「Amazon.co.jp: 靴ケア用品」「Amazon 売れ筋ランキング: シューケア用品 の中で最も人気のある商品です」など */
  const t = (txt.match(/^Title:\s*(.+)$/mi) || txt.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "";
  let x = String(t).replace(/\s+/g, " ").trim()
    .replace(/^Amazon(\.co\.jp)?[:：]?\s*/i, "")
    .replace(/^売れ筋ランキング[:：]?\s*/, "")
    .replace(/\s*の中で最も人気のある商品です.*$/, "")
    .replace(/\s*\|\s*Amazon.*$/i, "")
    .replace(/【[^】]*】/g, "")
    .trim();
  return GENRE_DROP.test(x) ? "" : x.slice(0, 60);
}

/* ---------- 日本語で取ってくるための細工（v0.89.0） ----------
   中継サービスは日本語ブラウザではないので、Amazonが英語のページを返してくることがある。
   ①URLで日本語を指定する ②Accept-Language を日本語で送る ③英語が返ってきたら採用しない、の3段構え。 */
const looksJa = (s) => /[^\x00-\x7F]/.test(String(s || ""));   // 非ASCII＝日本語が混じっている
const JA_HEADERS = { "Accept-Language": "ja-JP,ja;q=0.9" };     // CORSの安全リスト。preflightは出ない

/* Amazonは `/-/ja/` と `language=ja_JP` で日本語のページになる。楽天はそのまま */
function jaUrl(url) {
  try {
    const u = new URL(url);
    if (!isAmazonUrl(url)) return url;
    u.pathname = u.pathname.replace(/^\/-\/[a-z]{2}(_[A-Za-z]{2})?\//i, "/");   // /-/en/ を外す
    const asin = asinOf(url);
    if (asin) u.pathname = `/-/ja/dp/${asin}`;
    else u.pathname = "/-/ja" + u.pathname;
    u.searchParams.set("language", "ja_JP");
    return u.href;
  } catch { return url; }
}

/* 中継サービスを順に試して、最初に取れた「日本語の」ジャンル名を返す */
async function fetchGenre(url, log = () => {}) {
  const amazon = isAmazonUrl(url);
  if (!amazon && !isRakutenUrl(url)) { log("ジャンル", "楽天/AmazonのURLではない"); return ""; }
  const list = proxyList();
  if (!list.length) { log("ジャンル", "中継なしの設定のためスキップ"); return ""; }
  const target = jaUrl(url);
  if (target !== url) log("ジャンル", `日本語で開く → ${target}`);
  let en = "", enTries = 0;                                     // 英語で返ってきたぶん（保険）
  for (const tpl of list) {
    const via = (() => { try { return new URL(tpl.replace("{url}", "")).hostname; } catch { return tpl; } })();
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
      const res = await fetch(tpl.replace("{url}", encodeURIComponent(target)),
        { signal: ctrl.signal, headers: JA_HEADERS });
      clearTimeout(timer);
      if (!res.ok) { log("ジャンル", `${via} → HTTP ${res.status}`); continue; }
      const body = (await res.text()).slice(0, 900000);
      const name = amazon ? amazonGenreFromHtml(body) : genreFromPage(body);
      if (name && looksJa(name)) { log("ジャンル", `${via} → ${name}`); return name; }
      if (name) {
        en = en || name; enTries++;
        log("ジャンル", `${via} → 英語で返ってきた（${name}）。次の中継を試す`);
        /* 3本続けて英語なら、そのページは中継相手には英語でしか出てこない。粘らず切り上げる */
        if (enTries >= 3) { log("ジャンル", "3本続けて英語だったので打ち切る"); break; }
        continue;
      }
      log("ジャンル", `${via} → 取れたがパンくずが見つからない`);
    } catch (e) {
      log("ジャンル", `${via} → ${e.name === "AbortError" ? "タイムアウト" : "つながらない"}`);
    }
  }
  if (en) log("ジャンル", `日本語では取れなかった（英語では「${en}」）。英語は入れずにおく`);
  return "";
}
/* ジャンル名を自動で入れるタブか（ランキングの2つだけ。ライバルは店名なので対象外） */
const autoGenreTab = (key) => key === "amazon" || key === "rakuten";

/* 商品URLからメイン画像を1つ決める。
   Amazonウィジェット → 楽天API → メタ情報サービス → 中継してページを読む、の順に試す。 */
async function guessImage(url, log = () => {}) {
  if (!url) return "";
  const target = canonicalUrl(url);
  if (target !== url) log("URL", `ASINだけの形に直して照会: ${target}`);

  const amazon = imageCandidates(url);                 // 1) Amazon（URLのASINだけで完結）
  if (amazon.length) {
    const label = (c) => {
      const m = c.match(/[?&]tag=([^&]*)/);
      if (m) return `ウィジェット ${new URL(c).hostname.split(".")[0]} tag=${m[1] || "なし"}`;
      return "旧パターン " + (c.match(/\.(\d\d)\./) || [, "?"])[1];
    };
    for (const c of amazon) {
      const hit = await probeImage(c);
      log("Amazon", `${label(c)} → ${hit ? "画像あり" : "だめ"}`);
      if (hit) { log("結果", "Amazonの候補を採用"); return hit; }
    }
    log("Amazon", cfg.amazonTag
      ? "ASINからの候補では画像が読めない"
      : "ASINからの候補では画像が読めない（設定にアソシエイトタグを入れると通りやすくなります）");
  }

  for (const c of await rakutenImages(url, log)) {     // 2) 楽天ウェブサービス
    if (await probeImage(c)) { log("結果", "楽天APIの画像を採用"); return c; }
  }

  /* Amazonは中継でページを読むほうが当たるので先に。それ以外はメタ情報サービスを先に。 */
  const fromPage = async () => {
    const cand = await ogImages(target, log);
    for (const c of cand) {
      if (await probeImage(c)) { log("結果", "ページから拾った画像を採用"); return c; }
    }
    if (cand.length) log("ページ", `候補 ${cand.length} 件すべて画像として読めず`);
    return "";
  };
  const fromMeta = async () => {
    for (const c of await unfurlImages(target, log)) {
      if (await probeImage(c)) { log("結果", "メタ情報サービスの画像を採用"); return c; }
    }
    return "";
  };
  const steps = isAmazonUrl(url) ? [fromPage, fromMeta] : [fromMeta, fromPage];
  for (const step of steps) {
    const hit = await step();
    if (hit) return hit;
  }
  log("結果", "画像が見つかりませんでした");
  return "";
}

/* =========================================================
   データ
   ========================================================= */
function emptyData() {
  return {
    version: 3,
    updatedAt: "",
    fields: normFields(null),
    labels: normLabels(null, null),
    cols: normCols(null),
    sections: Object.fromEntries(SECTIONS.map((s) => [s.key, { items: [] }])),
  };
}
const itemsOf = (key) => (data.sections[key] ||= { items: [] }).items;

const normSt = (o) => {
  const out = {};
  for (const [k, v] of Object.entries(o || {})) if (v != null) out[String(k).slice(0, 24)] = String(v).slice(0, 40);
  return out;
};
const normUrlMore = (a) =>
  (Array.isArray(a) ? a : []).map((x) => String(x || "").trim()).filter(Boolean).slice(0, 19);
/* 2枚目以降の画像（v1.19.0）。1枚が重いので、枚数も1枚の長さも抑える */
const normImgMore = (a) =>
  (Array.isArray(a) ? a : [])
    .map((x) => String(x || "").trim().slice(0, 3_000_000)).filter(Boolean).slice(0, 9);

function normRank(it) {
  return {
    id:        it.id || uid(),
    name:      it.name || "",
    category:  it.category || "未分類",
    image:     it.image || "",              // アイキャッチ画像URL
    url:       it.url || "",
    urlAmazon: it.urlAmazon || "",        // Amazon側のURL
    urlRakuten: it.urlRakuten || "",      // 楽天側のURL
    nameAmazon: it.nameAmazon || "",        // amazon側のジャンル名
    modes:     normModes(it.modes),         // URL欄を文字として扱うか
    checkNote: it.checkNote || "",          // 確認内容
    checkedAt: ymd(it.checkedAt) || "",     // 最終確認日 (YYYY-MM-DD)
    picks: (Array.isArray(it.picks) ? it.picks : [])
      .map((p) => ({
        id:      p.id || uid(),
        addedAt: ymd(p.addedAt) || today(),        // 追加日
        urlAmazon:    p.urlAmazon || "",
        urlRakuten:   p.urlRakuten || "",
        suppliers:    normSuppliers(p.suppliers, p.urlSupplier),   // 仕入れ先（URL＋画像。v0.99.0）
        urlSupplier:  supUrls(normSuppliers(p.suppliers, p.urlSupplier)),  // 上の写し（検索・重複用）
        memo:         p.memo || "",                // 自由メモ（任意。v0.97.0）
        orderUrl:     p.orderUrl || "",            // 注文URL（買付済だけ。v1.8.0）
        /* 商品そのものに持たせるランキングURL（v1.16.4）。
           狩り場から拾った商品は元の行のURLを使うが、ここに入っていればそちらを優先する。
           「＋ 商品追加」で直に足した商品は元の行が無いので、ここだけが頼り。 */
        rankAmazon:   p.rankAmazon || "",
        rankRakuten:  p.rankRakuten || "",
        /* そのランキングページのカテゴリー名（v1.16.5）。URLを入れると自動で取りにいく。
           取れなければ手で打てる。表の「amazonランキング／楽天ライURL」列にはこれが出る。 */
        rankNameAmazon:  p.rankNameAmazon || "",
        rankNameRakuten: p.rankNameRakuten || "",
        /* 2件目以降のURL（v1.17.0）。1件目は上の urlAmazon / urlRakuten / orderUrl のまま */
        amazonMore:  normUrlMore(p.amazonMore),
        rakutenMore: normUrlMore(p.rakutenMore),
        orderMore:   normUrlMore(p.orderMore),
        refImage:     String(p.refImage || "").slice(0, 3_000_000),   // 形状参考の画像（v1.0.0）
        imageAmazon:  p.imageAmazon || "",
        imageRakuten: p.imageRakuten || "",
        /* 2枚目以降（v1.19.0）。1枚目は上の imageAmazon / imageRakuten のまま */
        imageAmazonMore:  normImgMore(p.imageAmazonMore),
        imageRakutenMore: normImgMore(p.imageRakutenMore),
        modes:   normModes(p.modes),               // URL欄を文字として扱うか
        image:   p.image || "",                    // 旧形式（移行に使う）
        url:     p.url || "",                      // 同上
        title:   p.title || p.note || p.name || "", // 商品名（旧 note / name から移行）
        check:   String(p.check ?? "before"),
        buy:     String(p.buy ?? "before"),
        sales30: p.sales30 == null ? "" : String(p.sales30),      // 30日販売数（自由入力）
        rival:   String(p.rival ?? ""),
        quality: String(p.quality ?? ""),
        st:      normSt(p.st),                     // 増やした項目の値
      })),
    createdAt: it.createdAt || nowIso(),
    updatedAt: it.updatedAt || it.createdAt || nowIso(),
  };
}

/* v1/v2 の型番商品（model + links[]）を共通形式へ */
function fromLegacyProduct(it) {
  const links = Array.isArray(it.links) ? it.links : [];
  const day = ymd(it.createdAt) || today();
  return normRank({
    id: it.id,
    name: [it.model, it.name].filter(Boolean).join("  "),
    category: it.category,
    url: links[0]?.url || "",
    picks: links.slice(1).map((l) => ({ addedAt: day, url: l.url, note: l.label || "" })),
    createdAt: it.createdAt,
    updatedAt: it.updatedAt,
  });
}
const isLegacyProduct = (it) => it && (it.model !== undefined || Array.isArray(it.links));

/* 旧形式の単一 url を、そのタブの1本目のURL項目へ移す */
/* 旧形式の商品（url / image が1本）を Amazon側・楽天側へ振り分ける */
function migratePicks(item, sectionKey) {
  item.picks = item.picks.map((p) => {
    if (p.url) {
      const s = PSIDE(urlSideOf(p.url, sectionKey));
      if (!p[s.url]) p[s.url] = p.url;
      if (p.image && !p[s.img]) p[s.img] = p.image;
    }
    delete p.url; delete p.image;
    return p;
  })
  /* v1.16.0: 以前は「amazonか楽天のURLが無い商品」を読むたびに落としていた。
     「＋ 商品追加」では商品名や仕入れ先URLだけで足せるので、それだと黙って消えてしまう。
     中身が何も無いものだけ落とす。 */
  .filter((p) => p.urlAmazon || p.urlRakuten || p.urlSupplier || p.title);
  return item;
}

function migrateUrl(x, fields) {
  if (!fields.length) return x;                       // URLを持たないセクション（直接追加）はそのまま
  if (x.url && !fields.includes("url") && !fields.some((f) => x[f])) {
    x[fields[0]] = x.url;
    x.url = "";
  }
  return x;
}

function normalize(d) {
  const out = emptyData();
  out.updatedAt = d?.updatedAt || "";
  out.fields = normFields(d?.fields);
  out.labels = upgradeLabels(normLabels(d?.labels, out.fields));
  out.cols   = normCols(d?.cols);
  addBuyPlan(out);                      // 「買付予定」を一度だけ足す（v0.95.0）
  addBuyOpt(out, "fixed", "仕入れ確定", "teal", ["plan", "before"], "buyfixed");   // v1.2.0
  addBuyOpt(out, "arrived", "到着分", "green", ["done"], "buyarrived");           // v1.15.0
  /* v1.18.5: 届いたあとに捨てたもの。灰色＝もう動かない。到着分（無ければ買付済）の次へ */
  addBuyOpt(out, "dumped", "到着後破棄分", "gray", ["arrived", "done"], "buydumped");
  const s = d?.sections || {};
  // v1（items が直下）からの移行
  const legacy = Array.isArray(d?.items) ? d.items : null;
  for (const sec of SECTIONS) {
    const raw = sec.key === "products"
      ? (legacy || s.products?.items || [])
      : (s[sec.key]?.items || []);
    const fields = sec.urlFields || ["url"];
    out.sections[sec.key].items = raw
      .map((it) => (isLegacyProduct(it) ? fromLegacyProduct(it) : normRank(it)))
      .map((x) => migrateUrl(x, fields))
      .map((x) => migratePicks(x, sec.key))
      /* URLの無い行は落とす。ただし落としすぎると中の商品ごと消えるので、v1.16.0 で2つ足した：
         ・直接追加の置き場（hidden）は、そもそもURLを持たない作りなので必ず残す
         ・商品がぶら下がっている行は、落とすとその商品も道連れになるので残す */
      .filter((x) => fields.some((f) => x[f])
                  || (sec.key === "products" && x.name)
                  || sec.hidden
                  || x.picks.length > 0);
  }
  reconcileLabels(out);
  return out;
}

/* v0.95.0: 買付の選択肢に「買付予定」を一度だけ差し込む。
   すでに保存されている選択肢（文言も色も編集できる）を壊さないよう、
   ・同じ値 plan がもう有れば何もしない
   ・買付前（先頭）の次に入れる。先頭が分からなければ末尾に足す
   ・一度やったら data.cols.mig.buyplan を立てて二度とやらない（消したい人は消せる） */
function addBuyPlan(d) { addBuyOpt(d, "plan", "買付予定", "blue", ["before"], "buyplan"); }

/* 買付の選択肢を1つだけ差し込む。after に挙げた値のうち、最初に見つかったものの次に入れる。
   すでに保存されている並び・文言・色は触らない。flag が立っていれば二度とやらない。 */
function addBuyOpt(d, v, label, color, after, flag) {
  const mig = (d.cols.mig ||= {});
  if (mig[flag]) return;
  mig[flag] = true;
  const list = d.labels?.buy;
  if (!Array.isArray(list) || !list.length) return;          // 項目ごと消していれば触らない
  if (list.some((o) => o.v === v)) return;
  let at = -1;
  for (const k of after) { at = list.findIndex((o) => o.v === k); if (at >= 0) break; }
  list.splice(at >= 0 ? at + 1 : list.length, 0, { v, label, color });
}

/* 選択肢が消された場合、その値を使っている商品を先頭の選択肢に寄せる */
/* 項目そのもの（並び・名前）の保存用 */
function normFields(raw) {
  const list = (Array.isArray(raw) ? raw : ST_DEFAULT_FIELDS)
    .filter((f) => f && typeof f === "object" && f.key)
    .map((f) => ({ key: String(f.key).slice(0, 24), title: String(f.title || "").slice(0, 24) || "項目" }))
    .filter((f, i, a) => a.findIndex((x) => x.key === f.key) === i)
    .slice(0, 20);
  return list;
}

function reconcileLabels(d) {
  /* 仕入れ先の状態（v1.20.0）。選択肢が消されたら、先頭の選択肢へ寄せる */
  const supOk = new Set((d.labels[SUP_ST_KEY] || SUP_ST_FIELD.opts).map((o) => o.v));
  const supFirst = (d.labels[SUP_ST_KEY] || SUP_ST_FIELD.opts)[0]?.v ?? "";
  for (const sec of Object.values(d.sections)) {
    for (const it of sec.items) {
      for (const p of it.picks) {
        for (const o of (p.suppliers || [])) if (!supOk.has(o.st ?? "")) o.st = supFirst;
      }
    }
  }
  for (const f of (d.fields || ST_DEFAULT_FIELDS)) {
    const ok = new Set((d.labels[f.key] || []).map((o) => o.v));
    const first = (d.labels[f.key] || [{ v: "" }])[0].v;
    for (const sec of Object.values(d.sections)) {
      for (const it of sec.items) {
        for (const p of it.picks) if (!ok.has(pickVal(p, f.key))) setPickVal(p, f.key, first);
      }
    }
  }
}

function loadCfg() {
  try {
    const raw = localStorage.getItem(LS_CFG);
    if (raw) cfg = Object.assign(cfg, JSON.parse(raw));
  } catch { /* noop */ }
  if (!cfg.branch) cfg.branch = "main";
  if (cfg.autoSave === undefined) cfg.autoSave = true;
}
function saveCfg() { localStorage.setItem(LS_CFG, JSON.stringify(cfg)); }

function loadCols() {
  try { colW = JSON.parse(localStorage.getItem(LS_COLS)) || {}; } catch { colW = {}; }
}
/* 旧版の localStorage に入っていた列幅を、一度だけ data.cols へ移す */
function migrateColsFromLocal() {
  const c = ensureCols();
  if (!colW || !Object.keys(colW).length) return;
  /* すでに設定済みなら触らない */
  if (COL_GROUPS.some((g) => Object.keys(c.layout[g] || {}).length)) return;
  for (const [k, v] of Object.entries(colW)) {
    if (k === "_rowH") c.rowH = Number(v) || ROW_H_DEF;
    else if (k === "_pickRowH") c.pickRowH = Number(v) || PROW_H_DEF;
    else if (Number(v) >= 40) for (const g of COL_GROUPS) (c.layout[g] ||= {})[k] = { w: Number(v) };
  }
  data.cols = normCols(c);
}
function saveCols() { persistLocal(); markDirty(true); }

/* 並べ替えの指定（手動並びを含む）はブラウザに残す */
function loadSort() {
  try {
    const o = JSON.parse(localStorage.getItem(LS_SORT)) || {};
    for (const k of Object.keys(filters)) if (o[k]) Object.assign(filters[k], o[k]);
  } catch { /* noop */ }
}
function saveSort() {
  localStorage.setItem(LS_SORT, JSON.stringify(
    Object.fromEntries(Object.entries(filters).map(([k, v]) => [k, { sort: v.sort, dir: v.dir }]))));
}
/* min を持つ列は、それより細くできない。中身（ボタンなど）が収まらなくなるため（v1.13.2） */
const colWidth = (c, grp) => Math.max(c.min || 0, colBox(grp, c.key).w ?? c.w ?? 0);
/* 表編集中は画像URL欄が入るので画像列を広げる（一覧表だけ） */
const effWidth = (c, grp = colGroupOf(view)) =>
  (tableEdit && c.key === "img" ? Math.max(colWidth(c, grp), 170) : colWidth(c, grp));

/* stamp=false のときは updatedAt を触らない（GitHubから読んだ内容をそのまま控える用） */
/* この端末の控え。localStorage には上限（5〜10MBほど）があり、
   超えると例外が飛んで、呼んだ側の処理が途中で止まってしまう。
   控えが取れなくてもGitHubへの保存は続けられるので、ここで受け止めて知らせるだけにする（v1.12.1）。 */
let lsWarned = false;

/* この端末の控えが、どのキーでどれだけ場所を使っているか（v1.16.5）。
   GitHub Pages は「kaiyoshida0318.github.io」ひとつが全ページ共通の置き場になるので、
   同じアカウントの別のページが使っているぶんもここに乗ってくる。 */
function lsUsage() {
  const rows = [];
  let total = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const n = ((localStorage.getItem(k) || "").length + k.length) * 2;   // UTF-16なので2倍
      total += n;
      rows.push({ key: k, kb: Math.round(n / 1024), mine: LS_MINE.includes(k) });
    }
  } catch { /* noop */ }
  rows.sort((a, b) => b.kb - a.kb);
  return { totalKB: Math.round(total / 1024), rows };
}
const LS_MINE = [LS_CFG, LS_DATA, LS_COLS, LS_SORT, "kata_data_v1"];

/* 使い終わった自分の古いキーを捨てる（v1.16.5）。
   kata_data_v1 は v2 へ移したあとの抜け殻。v1.12.1より前は画像を縮めずに持っていたので、
   ここに何MBも残っていることがあり、それが上限を食い潰して今の控えが保存できなくなる。
   消すのは「自分の古いキー」だけ。他のページのものには触らない。 */
function lsCleanup() {
  let freed = 0;
  if (!localStorage.getItem(LS_DATA)) return 0;          // 今の控えが無いなら、まだ捨てない
  for (const k of ["kata_data_v1"]) {
    const v = localStorage.getItem(k);
    if (v == null) continue;
    freed += Math.round(((v.length + k.length) * 2) / 1024);
    try { localStorage.removeItem(k); } catch { /* noop */ }
  }
  if (freed) logLine("控え", `古い控え（kata_data_v1）を捨てて ${freed}KB 空けました`);
  return freed;
}

/* ===== IndexedDB の控え（v1.16.8） =====
   localStorage は「<ユーザー名>.github.io」ひとつぶんを、同じアカウントの全ページで分け合う。
   他のページが上限（5〜10MB）を使い切っていると、こちらが何KBだろうと1バイトも書けない。
   IndexedDB は同じ置き場を使うが、割り当てが桁違いに大きいので、こちらへ逃がす。
   他のページのデータを消してもらわなくて済むのが肝心なところ。 */
const IDB_NAME = "kariba-shohin", IDB_STORE = "keep", IDB_KEY = "data";
let idbUsing = false;                       // いまIndexedDB側に控えているか
function idbOpen() {
  return new Promise((ok) => {
    try {
      const rq = indexedDB.open(IDB_NAME, 1);
      rq.onupgradeneeded = () => {
        const db = rq.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      rq.onsuccess = () => ok(rq.result);
      rq.onerror = () => ok(null);
    } catch { ok(null); }
  });
}
function idbRun(mode, fn) {
  return idbOpen().then((db) => new Promise((ok) => {
    if (!db) return ok(null);
    try {
      const tx = db.transaction(IDB_STORE, mode);
      const rq = fn(tx.objectStore(IDB_STORE));
      tx.oncomplete = () => { db.close(); ok(rq ? rq.result : true); };
      tx.onerror = tx.onabort = () => { db.close(); ok(null); };
    } catch { db.close(); ok(null); }
  }));
}
const idbGet = ()     => idbRun("readonly",  (st) => st.get(IDB_KEY));
const idbPut = (json) => idbRun("readwrite", (st) => st.put(json, IDB_KEY));
const idbDel = ()     => idbRun("readwrite", (st) => st.delete(IDB_KEY));

/* 起動時：localStorage と IndexedDB、新しいほうを使う（v1.16.8） */
async function loadLocalAny() {
  const ls = loadLocal();
  let idb = null;
  try {
    const raw = await idbGet();
    if (raw) { idb = normalize(JSON.parse(raw)); idbUsing = true; }
  } catch { /* noop */ }
  if (!ls)  return idb;
  if (!idb) return ls;
  const win = (idb.updatedAt || "") > (ls.updatedAt || "") ? "idb" : "ls";
  logLine("控え", `localStorage（${ls.updatedAt || "日時なし"}）と` +
    `IndexedDB（${idb.updatedAt || "日時なし"}）の新しいほう＝${win === "idb" ? "IndexedDB" : "localStorage"} を使います`);
  return win === "idb" ? idb : ls;
}

function persistLocal(stamp = true) {
  if (stamp) data.updatedAt = nowIso();
  const json = JSON.stringify(data);
  try {
    localStorage.setItem(LS_DATA, json);
    lsWarned = false;
    /* 向こうに古い控えが残っていると、次の起動でどちらを使うか迷う。片付けておく */
    if (idbUsing) { idbUsing = false; idbDel(); }
    paintStoreBadge();
    return;
  } catch { /* 下で片付けてやり直す */ }

  /* 1回目で落ちたら、自分の古いキーを捨ててもう一度だけ試す */
  const freed = lsCleanup();
  if (freed) {
    try {
      localStorage.setItem(LS_DATA, json);
      lsWarned = false;
      if (idbUsing) { idbUsing = false; idbDel(); }
      paintStoreBadge();
      return;
    } catch { /* まだ足りない */ }
  }

  /* localStorage が他のページで埋まっている。IndexedDB へ逃がす（v1.16.8）。
     ここが通れば、他のページのデータを消してもらう必要はない。 */
  const u = lsUsage();
  const other = u.rows.filter((r) => !r.mine).reduce((t, r) => t + r.kb, 0);
  idbPut(json).then((res) => {
    if (res) {
      idbUsing = true;
      if (!lsWarned) {
        lsWarned = true;
        logLine("控え", `localStorage が満杯（合計 ${u.totalKB}KB／うち別ページ ${other}KB）のため、` +
          `IndexedDB に控えました。読み書きは今までどおりです`);
        toast(`この端末の localStorage は同じGitHub Pagesの別ページで埋まっていたので、` +
          `控えを IndexedDB に切り替えました（何もしなくて大丈夫です）`);
      }
      paintStoreBadge();
      return;
    }
    /* IndexedDBも駄目。ここまで来たら、何が使っているかを必ず残す */
    logLine("控え失敗", `この端末に控えられませんでした（${dataKB()}KB）。` +
      `端末の控えは合計 ${u.totalKB}KB：` +
      u.rows.slice(0, 6).map((r) => `${r.key}${r.mine ? "" : "（別ページ）"}=${r.kb}KB`).join(" / "));
    if (!lsWarned) {
      lsWarned = true;
      toast(`この端末に控えられませんでした（合計 ${u.totalKB}KB のうち ${other}KB は同じGitHub Pagesの別ページぶん）。` +
        `⚙️設定 →「🗄 端末の控え」で中身を見て減らしてください。GitHubへの保存は続きます`, true);
    }
  });
}
/* 中身の総数。うっかり全消しを検知するための目安 */
/* 消し飛ばし防止の件数。pickTotal() は「いま開いているタブの件数」なので、
   ここで使うと買付予定などの絞り込みタブを開いただけで
   「件数が減った」と誤検知して保存が止まる（v1.6.0で修正）。全部を数える。 */
const totalCount = () =>
  SECTIONS.reduce((t, s) => t + itemsOf(s.key).length, 0) + allPicks().length;
function loadLocal() {
  for (const key of [LS_DATA, "kata_data_v1"]) {          // 旧キーからも拾う
    try {
      const raw = localStorage.getItem(key);
      if (raw) return normalize(JSON.parse(raw));
    } catch { /* noop */ }
  }
  return null;
}

/* 端末の控えの中身を出す（v1.16.6）。
   GitHub Pages は同じアカウントのページで置き場を分け合うので、
   「このツールのぶん」と「別ページのぶん」を分けて見せて、別ページのぶんは1つずつ消せるようにする。
   消してもGitHubのデータには何の影響もない。 */
const LS_LIMIT_KB = 5120;                      // だいたいの上限（ブラウザによって5〜10MB）
async function renderStorePane() {
  const sum = $("storeSum"), list = $("storeList");
  if (!sum || !list) return;
  const u = lsUsage();
  /* IndexedDB 側に逃がしている控え（v1.16.8） */
  let idbKB = 0;
  try { const raw = await idbGet(); if (raw) idbKB = Math.round((raw.length * 2) / 1024); } catch { /* noop */ }
  const mine = u.rows.filter((r) => r.mine).reduce((t, r) => t + r.kb, 0);
  const other = u.totalKB - mine;
  const pct = Math.min(100, Math.round((u.totalKB / LS_LIMIT_KB) * 100));
  const note = idbKB
    ? `<p class="store-note">localStorage が満杯なので、いまは <b>IndexedDB</b> のほうに控えています。
         読み書きは今までどおりで、何もしなくて大丈夫です。</p>`
    : "";
  sum.innerHTML = note + `
    <div class="store-bar"><span class="store-bar-mine" style="width:${Math.min(100, Math.round(mine / LS_LIMIT_KB * 100))}%"></span>
      <span class="store-bar-other" style="width:${Math.min(100, Math.round(other / LS_LIMIT_KB * 100))}%"></span></div>
    <div class="store-sum-tx">合計 <b>${u.totalKB}KB</b>（目安の上限 ${LS_LIMIT_KB}KB の約 ${pct}%）
      ／ <span class="store-k-mine">このツール ${mine}KB</span>
      ／ <span class="store-k-other">別ページ ${other}KB</span></div>`;
  const idbRow = idbKB ? `<div class="store-row mine idb">
      <span class="store-tag">このツール</span>
      <span class="store-key" title="IndexedDB（localStorageが満杯のときの逃がし先）">IndexedDB / ${esc(IDB_NAME)}</span>
      <span class="store-kb">${idbKB}KB</span>
      <button class="btn btn-ghost btn-xs store-del" data-idbdel="1"
              title="IndexedDB側の控えを消します（GitHubのデータには影響しません）">✕ 消す</button>
    </div>` : "";
  list.innerHTML = (idbRow || u.rows.length)
    ? idbRow + u.rows.map((r) => `<div class="store-row${r.mine ? " mine" : ""}">
        <span class="store-tag">${r.mine ? "このツール" : "別ページ"}</span>
        <span class="store-key" title="${esc(r.key)}">${esc(r.key)}</span>
        <span class="store-kb">${r.kb}KB</span>
        ${r.key === LS_DATA
          ? `<span class="store-keep" title="いま使っている控えなので消せません">使用中</span>`
          : `<button class="btn btn-ghost btn-xs store-del" data-storedel="${esc(r.key)}"
               title="この控えを消します（GitHubのデータには影響しません）">✕ 消す</button>`}
      </div>`).join("")
    : `<p class="hint">何も入っていません。</p>`;
  list.querySelector("[data-idbdel]")?.addEventListener("click", async () => {
    if (!confirm(`IndexedDB側の控え（${idbKB}KB）を消します。\n` +
      `GitHubにあるデータには影響しません。よろしいですか？`)) return;
    await idbDel();
    idbUsing = false;
    logLine("控え", `IndexedDB側の控えを捨てました（${idbKB}KB）`);
    toast(`${idbKB}KB 空きました`);
    renderStorePane(); paintStoreBadge();
  });
  list.querySelectorAll("[data-storedel]").forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.storedel;
      const kb = u.rows.find((r) => r.key === k)?.kb || 0;
      if (!confirm(`「${k}」（${kb}KB）を、この端末から消します。\n` +
        `GitHubにあるデータには影響しません。よろしいですか？`)) return;
      try { localStorage.removeItem(k); } catch { /* noop */ }
      logLine("控え", `${k} を捨てました（${kb}KB）`);
      toast(`${kb}KB 空きました`);
      renderStorePane(); paintStoreBadge();
    };
  });
}

/* =========================================================
   自動保存
   手が止まって AUTO_IDLE ms、または触り続けていても AUTO_MAX ms で保存する。
   タブを閉じる/裏に回すときにも保存を試みる。
   ========================================================= */
const AUTO_IDLE = 4000;
const AUTO_MAX  = 60000;
let autoTimer = null;   // 予約中のタイマー
let dirtySince = 0;     // 最初に汚れた時刻
let saving = false;     // 保存中
let saveAgain = false;  // 保存中にさらに変更された
let savedAt = "";       // 最後に保存できた時刻 HH:MM
let saveErr = "";       // 直近の保存エラー
let saveFails = 0;      // 連続失敗回数（一時的な不調に備えて数回だけ再試行する）
let booting = true;     // 起動中（GitHubと突き合わせるまで保存させない）
let remoteCount = null; // 最後にGitHubから読んだときの件数（消し飛ばし防止の目安）
const RETRY_WAIT = 30000;
const RETRY_MAX  = 5;

const canSave = () => cfgReady() && Boolean(cfg.pat);

function markDirty(v) {
  dirty = v;
  if (v) {
    saveErr = ""; saveFails = 0;
    if (!dirtySince) dirtySince = Date.now();
    scheduleAutoSave();
  } else {
    dirtySince = 0;
    clearTimeout(autoTimer); autoTimer = null;
  }
  renderSaveState();
}

function scheduleAutoSave() {
  if (booting || !cfg.autoSave || !canSave() || saving) return;
  if (heldMoves.size || holdSave) return;   // 下の「保存」を押してもらうまで待つ（v1.6.0 / v1.6.4）
  clearTimeout(autoTimer);
  const capLeft = dirtySince + AUTO_MAX - Date.now();
  autoTimer = setTimeout(() => saveToGitHub(true), Math.max(0, Math.min(AUTO_IDLE, capLeft)));
}

function renderSaveState() {
  const el = $("saveState");
  let cls = "dirty-badge", txt = "";
  if (saving)        { cls += " is-saving"; txt = "⟳ 保存中…"; }
  else if (saveErr)  {
    cls += " is-err";
    txt = saveErr.startsWith("件数が") ? "⚠ 保存を止めました（クリックで確認）" : "⚠ 保存できず（クリックで再試行）";
  }
  else if (dirty)    { txt = cfg.autoSave && canSave() ? "● 未保存（まもなく保存）" : "● 未保存"; }
  else if (savedAt)  { cls += " is-saved";  txt = `✓ ${savedAt} 保存済み`; }
  el.className = cls;
  el.textContent = txt;
  el.hidden = !txt;
  el.title = saveErr || "";

  /* 保存するものが無いときは、押さないといけない感じを消す（v1.9.1）。
     押せなくはしない（同じ中身をもう一度上げたいことがあるので）。 */
  const sb = $("btnSaveGh");
  if (sb && !saving) {
    const need = dirty || Boolean(saveErr);
    sb.classList.toggle("is-idle", !need);
    sb.title = need
      ? (saveErr ? "保存できていません。押すともう一度ためします" : "GitHubに保存します")
      : (savedAt ? `保存するものはありません（${savedAt} 保存済み）` : "保存するものはありません");
  }
  renderSaveBar();
}

/* =========================================================
   ヘッダー
   ========================================================= */
function renderNav() {
  /* タブは2つのまとまりに分かれている。その頭に【狩り場】【商品】を出す（v1.6.1 / v1.15.0で改名）。
     押すところではなく、どこを見ているかの目印。いま居るほうを赤くする。 */
  const grpOf = (s) => (isAdded(s.key) ? "商品" : "狩り場");
  const here = SEC(view) ? grpOf(SEC(view)) : "";
  const done = new Set();
  $("gnav").innerHTML = NAV_SECTIONS().map((s) => {
    const g = grpOf(s);
    let head = "";
    if (!done.has(g)) {
      done.add(g);
      head = `<span class="gnav-grp${g === here ? " on" : ""}${done.size > 1 ? " sep" : ""}">【${g}】</span>`;
    }
    if (s.divider) head += `<span class="gnav-div" aria-hidden="true"></span>`;   // v1.14.2
    return head + `
    <button class="gnav-item${view === s.key ? " on" : ""}" data-k="${s.key}">
      <span class="gnav-ico">${s.icon}</span>${esc(secLabel(s))}
      <span class="gnav-cnt">${isAdded(s.key) ? pickTotal(s.key) : itemsOf(s.key).length}</span>
    </button>`;
  }).join("");
  $("gnav").querySelectorAll(".gnav-item").forEach((b) => {
    b.onclick = () => { view = b.dataset.k; renderAll(); };
  });
}

/* タブごとに色を差し替えて、役割の違いを見た目でも分ける */
function applySecTheme() {
  const s = SEC(view);
  const r = document.documentElement.style;
  r.setProperty("--sec", s.accent || "var(--accent)");
  r.setProperty("--sec-soft", s.tint || "var(--row-alt)");
  document.body.dataset.view = view;
  document.body.dataset.kind = s.kind || "list";
}

/* タブの下の帯。巡回リストは役割の説明、作業リストは進み具合を出す */
function renderSecBand() {
  const s = SEC(view);
  const band = $("secBand");
  const pill = `<span class="sec-role">${s.icon} ${esc(s.role || "")}</span>`;

  if (s.kind === "added") {
    const rows = picksOfView();
    const chip = (field, o) => {
      const n = rows.filter((r) => pickVal(r.p, field) === o.v).length;
      return n ? `<span class="sec-chip ${o.cls}">${esc(o.label)} <b>${n}</b></span>` : "";
    };
    const today0 = rows.filter((r) => r.p.addedAt === today()).length;
    band.innerHTML = pill +
      `<span class="sec-stat">今日 <b>${today0}</b> 件 / 全 <b>${rows.length}</b> 件</span>` +
      (hasField("check") ? `<span class="sec-chips">${stList("check").map((o) => chip("check", o)).join("")}</span>` : "") +
      (hasField("buy") ? `<span class="sec-chips">${stList("buy").map((o) => chip("buy", o)).join("")}</span>` : "");
    return;
  }
  const n = itemsOf(view).length;
  const picks = itemsOf(view).reduce((t, it) => t + it.picks.length, 0);
  const stale = itemsOf(view).filter((it) => { const d = daysSince(it.checkedAt); return d == null || d > STALE_DAYS; }).length;
  band.innerHTML = pill +
    `<span class="sec-stat">${esc(s.unit || "ジャンル")} <b>${n}</b> / 拾った商品 <b>${picks}</b>` +
    (stale ? ` / <span class="sec-stale">${STALE_DAYS}日以上みてない <b>${stale}</b></span>` : "") + `</span>` +
    `<span class="sec-desc">${esc(s.desc || "")}</span>`;
}

/* ヘッダーの「🗄 容量」の札。使いすぎていたら色を変えて知らせる（v1.16.7） */
function paintStoreBadge() {
  const el = $("storeCnt");
  if (!el) return;
  const u = lsUsage();
  const pct = Math.round((u.totalKB / LS_LIMIT_KB) * 100);
  el.textContent = u.totalKB >= 1024 ? `${(u.totalKB / 1024).toFixed(1)}MB` : `${u.totalKB}KB`;
  const btn = $("btnStore");
  btn.classList.toggle("warn", pct >= 70 && pct < 90);
  btn.classList.toggle("bad",  pct >= 90);
  btn.classList.toggle("idb", idbUsing);
  btn.title = `この端末が覚えている控え 合計 ${u.totalKB}KB（目安の上限の約 ${pct}%）。` +
    (idbUsing ? "localStorageが満杯なのでIndexedDBに控えています。" : "") + "押すと中身を見られます";
}

function renderHeadBits() {
  $("repoBadge").textContent = cfg.owner && cfg.repo ? `${cfg.owner}/${cfg.repo}` : "未設定";
  $("repoBadge").classList.toggle("unset", !(cfg.owner && cfg.repo));
  $("verLabel").textContent = "v" + VERSION;
  paintStoreBadge();
}

function categories(key) {
  const fixed = catList(key);
  if (fixed.length) {                       // 決まった選択肢のタブ（強さ など）
    const used = new Set(itemsOf(key).map((i) => i.category || "未分類"));
    const out = fixed.filter((o) => o.v).map((o) => o.v);
    if (used.has("未分類")) out.unshift("未分類");
    return out;
  }
  return Array.from(new Set(itemsOf(key).map((i) => i.category || "未分類")))
    .sort((a, b) => a.localeCompare(b, "ja"));
}

function renderToolbar() {
  const s = SEC(view);
  $("q").placeholder = s.search;
  $("q").value = F().q;
  $("btnNew").textContent = s.add;
  $("btnNew").hidden      = Boolean(s.kind === "added");     // 商品は各行の「＋ 商品」から追加する
  $("btnEditMode").hidden = Boolean(s.kind === "added");
  $("btnWidth").classList.toggle("on", widthMode);
  /* 「＋ 商品追加」は「対応前」だけに出す（v1.16.0）。足した商品は色なし＝対応前に入る */
  $("btnPickNew").hidden = view !== DIRECT_TAB;

  /* ジャンル名を自動で入れられるタブ（ランキング2つ）だけに出す */
  $("btnGenreAll").hidden = !autoGenreTab(view);
  if (!genreAllBusy) paintGenreAllBtn();

  const seg = (k, label, cnt, on) =>
    `<button class="seg-btn${on ? " on" : ""}" data-k="${esc(k)}">${esc(label)}<span class="seg-cnt">${cnt}</span></button>`;

  if (s.kind === "added") {                                  // 出所（どのタブから追加したか）で絞る
    const rows = picksOfView();
    /* 裏の置き場（直接追加）は、中身があるときだけ絞り込みに出す（v1.16.0） */
    const srcs = SECTIONS.filter((x) =>
      !isAdded(x.key) && (!x.hidden || rows.some((r) => r.sec === x.key)));
    $("catSeg").innerHTML =
      seg("*", "すべて", rows.length, F().cat === "*") +
      srcs.map((x) => seg(x.key, x.label, rows.filter((r) => r.sec === x.key).length, F().cat === x.key)).join("");
    $("catSeg").querySelectorAll(".seg-btn").forEach((b) => {
      b.onclick = () => { F().cat = b.dataset.k; renderToolbar(); renderBody(); };
    });
    return;
  }

  if ((SEC(view).omit || []).includes("cat")) { $("catSeg").innerHTML = ""; return; }
  const cats = categories(view);
  $("catSeg").innerHTML = cats.length < 2 ? "" :
    seg("*", "すべて", itemsOf(view).length, F().cat === "*") +
    cats.map((c) => seg(c, c, itemsOf(view).filter((i) => (i.category || "未分類") === c).length, F().cat === c)).join("");
  $("catSeg").querySelectorAll(".seg-btn").forEach((b) => {
    b.onclick = () => { F().cat = b.dataset.k; renderToolbar(); renderBody(); };
  });

  $("rankCatList").innerHTML = cats.map((c) => `<option value="${esc(c)}">`).join("");
}

/* 画像は裏で取りにいく。取れたらその行だけ差し替える */
async function fetchPickImage(sectionKey, itemId, pickId, side) {
  const sd = PSIDE(side);
  const key = `${itemId}|${pickId}|${sd.k}`;
  if (imgBusy.has(key)) return;
  const at0 = locatePick(`${itemId}|${pickId}`);
  const url = at0?.p[sd.url];
  if (!url) return;

  imgBusy.add(key);
  paintPickThumb(key);

  let found = "";
  try { found = await guessImage(url); } catch { /* noop */ }
  imgBusy.delete(key);

  const at = locatePick(`${itemId}|${pickId}`);
  if (!at) return;                      // 取得中に消された
  if (found && !at.p[sd.img]) {
    at.p[sd.img] = found;
    at.it.updatedAt = nowIso();
    persistLocal(); markDirty(true);
  }
  paintPickThumb(key);
}

/* 画像セルだけを描き直す（入力中のフォーカスを飛ばさないため） */
function paintPickThumb(key) {
  const cell = $("list").querySelector(`[data-pickimg="${CSS.escape(key)}"]`);
  if (!cell) return;
  const [itemId, pickId, side] = key.split("|");
  const at = locatePick(`${itemId}|${pickId}`);
  if (at) cell.innerHTML = pickThumb(at.it.id, at.p, side);
}

/* =========================================================
   一覧
   ========================================================= */
function visibleItems() {
  const q = F().q.trim().toLowerCase();
  const list = itemsOf(view)
    .filter((it) => {
      if (F().cat !== "*" && (it.category || "未分類") !== F().cat) return false;
      if (!q) return true;
      const hay = [it.name, it.nameAmazon, it.category, it.url, it.urlAmazon, it.urlRakuten, it.checkNote,
                   it.picks.map((p) => [p.title, p.urlAmazon, p.urlRakuten].join(" ")).join(" ")].join(" ");
      return hay.toLowerCase().includes(q);
    });
  const sorted = F().sort === "manual" ? list : list.sort(comparator());
  if (!pinned.size) return sorted;
  const pin = [], rest = [];                      // 新しく登録した行はどの並びでも一番上
  for (const x of sorted) (pinned.has(x.id) ? pin : rest).push(x);
  pin.sort((a, b) => pinned.get(b.id) - pinned.get(a.id));
  return [...pin, ...rest];
}

/* 「追加した商品」ビュー：絞り込み後、追加日の新しい順 */
function visiblePicks() {
  const q = F().q.trim().toLowerCase();
  return picksOfView()
    .filter((r) => {
      if (F().cat !== "*" && r.sec !== F().cat) return false;
      if (!q) return true;
      const hay = [r.p.title, r.p.urlAmazon, r.p.urlRakuten, r.p.sales30,
                   r.item.name, r.item.category, SEC(r.sec).label].join(" ");
      return hay.toLowerCase().includes(q);
    })
    .sort((a, b) => (b.p.addedAt || "").localeCompare(a.p.addedAt || ""));
}

/* 並べ替え。列見出しクリックで key/dir が切り替わる */
function comparator() {
  const { sort, dir } = F();
  const sgn = dir === "asc" ? 1 : -1;
  const val = (it) => {
    switch (sort) {
      case "name":       return it.name || it.model || "";
      case "nameAmazon": return it.nameAmazon || "";
      case "model":     return it.model || "";
      case "category": {
        /* 決まった選択肢のタブ（強さ）は、選択肢の並び順で揃える */
        const list = catList(view);
        if (list.length) {
          const i = list.findIndex((o) => o.v === (it.category || ""));
          return String(i < 0 ? 99 : i).padStart(3, "0");
        }
        return it.category || "";
      }
      case "checkedAt": return it.checkedAt || "";
      case "picks":     return String((it.picks || []).length).padStart(6, "0");
      case "links":     return String((it.links || []).length).padStart(6, "0");
      default:          return it.updatedAt || "";
    }
  };
  return (a, b) => sgn * String(val(a)).localeCompare(String(val(b)), "ja", { numeric: true });
}

function setSort(key) {
  pinned.clear();                                 // 自分で並べ替えたら新着の固定は解除
  const f = F();
  if (key === "manual") {
    if (f.sort === "manual") { f.sort = SEC(view).defSort || "checkedAt"; f.dir = "desc"; }
    else { data.sections[view].items = itemsOf(view).slice().sort(comparator()); f.sort = "manual"; persistLocal(); }
    saveSort(); renderBody();
    return;
  }
  if (f.sort === key) f.dir = f.dir === "asc" ? "desc" : "asc";
  else { f.sort = key; f.dir = key === "checkedAt" || key === "updatedAt" ? "desc" : "asc"; }
  saveSort(); renderBody();
}

/* ↑↓ で行を1つ動かす。自動並べ替え中なら、今見えている順を確定してから手動並びに切り替える */
function moveRow(id, delta) {
  pinned.clear();                                 // 手で動かし始めたら新着の固定は解除
  const vis = visibleItems();
  const i = vis.findIndex((x) => x.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= vis.length) return;

  if (F().sort !== "manual") {
    data.sections[view].items = itemsOf(view).slice().sort(comparator());
    F().sort = "manual";
    saveSort();
    toast("手動の並びに切り替えました（列見出しを押すと自動に戻ります）");
  }
  const arr = itemsOf(view);
  const a = arr.findIndex((x) => x.id === vis[i].id);
  const b = arr.findIndex((x) => x.id === vis[j].id);
  [arr[a], arr[b]] = [arr[b], arr[a]];
  persistLocal(); markDirty(true); renderBody();
}
function sortMark(key) {
  const f = F();
  return f.sort === key ? `<span class="sort-mark">${f.dir === "asc" ? "▲" : "▼"}</span>` : "";
}
function th(key, label, cls) {
  return `<th class="${cls} sortable${F().sort === key ? " on" : ""}" data-sort="${key}">${esc(label)}${sortMark(key)}</th>`;
}

function renderBody() {
  closeStMenu(); closeDupMenu(); closeUrlMenu();
  buildUrlIndex();
  buildOrderIndex();
  const s = SEC(view);
  const added = s.kind === "added";
  const list  = added ? visiblePicks() : visibleItems();
  const total = added ? pickTotal() : itemsOf(view).length;

  $("countLabel").textContent = total ? `${list.length} / ${total} 件` : "";
  $("emptyState").hidden = list.length > 0;
  $("emptyTtl").textContent = total ? "条件に合うものがありません" : s.emptyTtl;
  $("emptySub").textContent = total
    ? (added ? "検索語や出所の絞り込みを外してみてください。" : "検索語やカテゴリの絞り込みを外してみてください。")
    : s.emptySub;

  renderSecBand();
  $("list").innerHTML = added ? addedTable(list) : rankTable(list);

  const root = $("list");
  root.querySelectorAll("th.sortable").forEach((h) => {
    h.onclick = () => setSort(h.dataset.sort);
  });
  bindResizers(root);
  bindWidthRow(root);
  bindUrlTips(root);
  bindOrderAdd(root);
  fitColumns();
  root.querySelectorAll("[data-dup]").forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); openDupMenu(b); };
  });
  root.querySelectorAll("[data-urlmore]").forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); openUrlMenu(b); };
  });
  root.querySelectorAll("[data-detail]").forEach((b) => {
    /* data-pane が無いボタン（狩り場側の「確認」）は、今までどおり仕入れ先の面から開く */
    b.onclick = (e) => { e.stopPropagation(); openSupFor(b.dataset.detail, b.dataset.pane || "ref"); };
  });
  root.querySelectorAll("[data-multiedit]").forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      const inp = urlInputOf(b);
      if (inp) openSupModal(inp);
      else toast("この欄の仕入れ先を開けませんでした", true);
    };
  });
  root.querySelectorAll("[data-f]").forEach((inp) => {
    const commit = () => {
      const it = itemsOf(view).find((i) => i.id === inp.dataset.id);
      if (!it) return;
      const f = inp.dataset.f;
      let v = inp.value.trim();
      const w = weeklyFix(view, f, v);                 // 楽天ランキングURLは週間に寄せる（v1.10.0）
      if (w !== v) { v = w; inp.value = w; toast("楽天ランキングURLを週間に直しました"); }
      const urlFs = urlFieldsOf(view);
      if (urlFs.includes(f) && !v && !urlFs.some((x) => x !== f && it[x])) {
        inp.value = it[f]; toast("URLをすべて空にはできません", true); return;
      }
      const nv = f === "category" ? (v || "未分類") : v;
      if ((it[f] ?? "") === nv) return;                        // 変わっていない（v1.13.3）
      it[f] = nv;
      it.updatedAt = nowIso();
      persistLocal(); markDirty(true);
      if (f === "category") renderToolbar();
      /* URLを入れて、そのモールのジャンル名が空なら、パンくずから入れてみる */
      const GF = { urlRakuten: "name", urlAmazon: "nameAmazon" };
      if (GF[f] && v && !it[GF[f]] && autoGenreTab(view) && !isTextMode(it, f)) {
        const sec = view, id = it.id, target = GF[f];
        fetchGenre(v).then((name) => {
          const cur = itemsOf(sec).find((x) => x.id === id);
          if (!name || !cur || cur[target]) return;
          cur[target] = name; cur.updatedAt = nowIso();
          upsert(sec, cur);
          toast(`ジャンル名を取り込みました：${name}`);
        });
      }
    };
    inp.onchange = commit;
    if (inp.dataset.f === "image") {
      inp.oninput = () => {
        const cell = inp.closest("td");
        const old = cell.querySelector(".thumb");
        const html = thumbTag(inp.value.trim(), "eyecatch", inp.dataset.id);
        old.outerHTML = html;
      };
    }
  });
  // 画像なしのサムネ：押すともう一度取りにいく
  root.querySelectorAll("[data-pickretry]").forEach((b) => {
    b.onclick = () => {
      const [itemId, pickId, side] = b.dataset.pickretry.split("|");
      const at = locatePick(`${itemId}|${pickId}`);
      if (at) fetchPickImage(at.sec, at.it.id, at.p.id, side);
    };
  });
  // 並び：↑↓ で1つずつ動かす
  root.querySelectorAll("[data-move]").forEach((b) => {
    b.onclick = () => {
      const [id, dir] = b.dataset.move.split("|");
      moveRow(id, dir === "up" ? -1 : 1);
    };
  });
  // 大カテゴリ（決まった選択肢のタブ）
  root.querySelectorAll("[data-cat]").forEach((btn) => {
    btn.onclick = () => {
      const it = itemsOf(view).find((i) => i.id === btn.dataset.cat);
      if (!it) return;
      openStMenu(btn, catList(view), it.category || "", (v) => {
        it.category = v;
        it.updatedAt = nowIso();
        upsert(view, it);
      });
    };
  });
  // 区分：選び直すとその区分のタブへ行が移る
  root.querySelectorAll("[data-side]").forEach((btn) => {
    btn.onclick = () => {
      const from = view;
      openStMenu(btn, SIDES, SEC(from).side, (v) => {
        const to = sideSecOf(v);
        const it = itemsOf(from).find((i) => i.id === btn.dataset.side);
        if (!it || to === from) return;
        moveItem(it, from, to);
      });
    };
  });
  root.querySelectorAll("[data-del]").forEach((b) => {
    b.onclick = () => {
      const it = itemsOf(view).find((i) => i.id === b.dataset.del);
      if (!confirm(`「${it.name}」を削除します。よろしいですか？`)) return;
      removeById(view, it.id);
      toast("削除しました");
    };
  });
  root.querySelectorAll("[data-addpick]").forEach((b) => {
    b.onclick = () => {
      const id = b.dataset.addpick;
      openRows.add(id);
      addRows.add(id);
      renderBody();
      setTimeout(() => {
        const row = $("list").querySelector(`tr.pick-new[data-for="${id}"]`);
        if (row) {
          row.querySelector(".pick-url")?.focus();
          row.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }
      }, 30);
    };
  });
  root.querySelectorAll("[data-canceladd]").forEach((b) => {
    /* 入力行だけでなく、その下に開いた「チェックした商品」ごとたたむ */
    b.onclick = () => {
      const id = b.dataset.canceladd;
      addRows.delete(id); openRows.delete(id);
      renderBody();
    };
  });
  root.querySelectorAll("[data-expand]").forEach((b) => {
    b.onclick = () => {
      const id = b.dataset.expand;
      if (openRows.has(id)) { openRows.delete(id); addRows.delete(id); }
      else openRows.add(id);
      renderBody();
    };
  });
  root.querySelectorAll("[data-edit]").forEach((b) => {
    b.onclick = () => openRank(itemsOf(view).find((i) => i.id === b.dataset.edit));
  });
  // 確認日：直接入力
  root.querySelectorAll("[data-checkdate]").forEach((inp) => {
    inp.onchange = () => {
      const it = itemsOf(view).find((i) => i.id === inp.dataset.checkdate);
      it.checkedAt = inp.value || "";
      it.updatedAt = nowIso();
      upsert(view, it);
    };
  });
  // 確認日：本日反映
  root.querySelectorAll("[data-today]").forEach((b) => {
    b.onclick = () => {
      const it = itemsOf(view).find((i) => i.id === b.dataset.today);
      it.checkedAt = today();
      it.updatedAt = nowIso();
      upsert(view, it);
      toast("確認日を今日にしました");
    };
  });

  // 商品欄を閉じる
  root.querySelectorAll("[data-rowclose]").forEach((b) => {
    b.onclick = () => { const id = b.dataset.rowclose; openRows.delete(id); addRows.delete(id); renderBody(); };
  });

  /* 常設の入力行（表の1行目）から追加 */
  root.querySelectorAll("tr.pick-new").forEach((row) => {
    const id  = row.dataset.for;
    /* 列を非表示にしていると入力欄が無いことがある */
    const inp = (sel) => row.querySelector(sel);
    const val = (sel) => { const el = inp(sel); return el ? el.value.trim() : ""; };
    const add = async () => {
      if (!inp(".pick-url")) { toast("URLの列が非表示です。▦ 列管理 で表示してください", true); return; }
      const url = val(".pick-url");
      if (!url) { toast("商品URLを入力してください", true); inp(".pick-url").focus(); return; }
      const it = itemsOf(view).find((i) => i.id === id);
      const sd = PSIDE(sideKeyOf(view));                 // このタブのモール側に入れる
      const od = PSIDE(sd.k === "amazon" ? "rakuten" : "amazon");
      const image = val(".pick-image");
      const url2  = val(".pick-url2");                   // もう片方のモール（任意）
      const pickId = uid();
      it.picks.unshift({
        id:      pickId,
        addedAt: val(".pick-added") || today(),
        title:   val(".pick-title"),
        urlAmazon: "", urlRakuten: "", imageAmazon: "", imageRakuten: "",
        [sd.url]: cleanPickUrl(sd.url, url),
        [sd.img]: image,
        [od.url]: cleanPickUrl(od.url, url2),
        [od.img]: val(".pick-image2"),
        ...(() => {                                // 仕入れ先（任意・複数可）
          const el = inp(".pick-url3");
          if (!el) return { suppliers: [], urlSupplier: "" };
          const list = safeSup(el);
          if (list.length) list[0] = { ...list[0], url: el.value.trim() };
          else if (el.value.trim()) list.push({ url: el.value.trim(), img: "" });
          const kept = list.filter((o) => o.url);
          return { suppliers: kept, urlSupplier: supUrls(kept), refImage: el.dataset.ref || "" };
        })(),
        sales30: val(".pick-sales"),
        memo:    val(".pick-memo"),
        ...Object.fromEntries(Object.values(BUILTIN_VAL).map((k) => [k, stFirst(k)])),
        st: Object.fromEntries(stFields().filter((f) => !BUILTIN_VAL[f.key]).map((f) => [f.key, stFirst(f.key)])),
      });
      it.updatedAt = nowIso();
      const sec = view;
      upsert(sec, it);                                   // 追加はここで完了。待たせない
      toast(image ? "商品を追加しました" : "商品を追加しました（画像は裏で取得します）");
      if (!image) fetchPickImage(sec, id, pickId, sd.k); // 画像は裏で取りにいく
      if (url2 && !val(".pick-image2")) fetchPickImage(sec, id, pickId, od.k);
      setTimeout(() => {
        const next = $("list").querySelector(`tr.pick-new[data-for="${id}"] .pick-url`);
        if (next) next.focus();
      }, 30);
    };
    /* 「URLから自動取得」の札 → 押したら手入力欄に変わる */
    row.querySelectorAll("[data-imgauto]").forEach((b) => {
      b.onclick = () => {
        const inp = row.querySelector("." + b.dataset.imgauto);
        b.hidden = true;
        if (inp) { inp.hidden = false; inp.focus(); }
      };
    });
    /* 打ちかけたものを捨てることになるので、何か入っていたら一度きく。
       日付は最初から今日が入っているので、入力したうちに数えない */
    const cancel = () => {
      const typed = [...row.querySelectorAll("input, textarea")]
        .some((el) => el.type !== "date" && el.value.trim());
      if (typed && !confirm("入力した内容を捨てて、この行を閉じます。よろしいですか？")) return;
      addRows.delete(id);
      renderBody();
    };
    const addBtn = row.querySelector(".pick-add");
    if (addBtn) addBtn.onclick = add;
    const cnBtn = row.querySelector(".pick-cancel");
    if (cnBtn) cnBtn.onclick = cancel;
    row.querySelectorAll("input, textarea").forEach((inp) => {
      inp.onkeydown = (e) => {
        if (e.key === "Escape") { e.preventDefault(); cancel(); return; }
        /* メモは改行を打てるようにしておく */
        if (e.key === "Enter" && inp.tagName !== "TEXTAREA") { e.preventDefault(); add(); }
      };
    });
  });

  root.querySelectorAll("[data-pickdel]").forEach((b) => {
    b.onclick = () => delPick(b.dataset.pickdel);
  });

  root.querySelectorAll("[data-memo]").forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); openMemo(b); };
  });
  root.querySelectorAll("[data-pickmemo]").forEach((t) => {
    t.onchange = () => {
      const at = locatePick(t.dataset.pickmemo);
      if (!at) return;
      if ((at.p.memo || "") === t.value.trim()) return;        // 変わっていない（v1.13.3）
      at.p.memo = t.value.trim();
      at.it.updatedAt = nowIso();
      persistLocal(); markDirty(true);
    };
  });
  /* いつでも打てる行（商品側）。何か触ったときだけ操作列の「保存」を出す（v1.13.2） */
  root.querySelectorAll("tr.row-live").forEach((row) => {
    /* 打ち始めた時点の値を控えておき、元に戻ったら印も消す（v1.13.3）。
       触っただけ・開いただけで「保存」が出てしまうのを防ぐ */
    const was = new Map();
    row.querySelectorAll("[data-pf]").forEach((el) => { was.set(el, el.value); el.dataset.was = el.value; });
    const mark = () => {
      const moved = [...was].some(([el, v]) => el.value !== v);
      row.classList.toggle("row-dirty", moved);
    };
    row.querySelectorAll("[data-pf]").forEach((el) => {
      el.addEventListener("input", mark);
      el.addEventListener("change", mark);
    });
  });
  /* 同じ注文番号の行に、色つきの線を引き直す（v1.13.2）。
     描き直さずに当てたいので、クラスと色だけを付け替える */
  function paintSameOrders() {
    document.querySelectorAll("[data-pickourl]").forEach((el) => {
      const at = locatePick(el.dataset.pickourl);
      const no = at ? orderNoOf(at.p.orderUrl) : "";
      const n  = no ? (orderCount.get(no) || 0) : 0;
      const box = el.parentElement;
      const col = n >= 2 ? orderColor(at.p.orderUrl) : "";
      box.classList.toggle("same-order", Boolean(col));
      if (col) {
        box.style.setProperty("--order-c", col);
        box.title = `同じ注文がほかに${n - 1}件あります（${orderDay(at.p.orderUrl)}の注文）`;
      } else {
        box.style.removeProperty("--order-c");
        box.removeAttribute("title");
      }
    });
  }
  root.querySelectorAll("[data-pickourl]").forEach((inp) => {
    const go = inp.parentElement.querySelector(".ourl-go");
    const sync = () => {
      const u  = inp.dataset.full || "";       // 飛び先は枝番まで含めたフルの値から作る
      const to = orderLink(u);
      go.href = to || "#";
      go.classList.toggle("off", !to);
      go.title = to ? "開く: " + to : (u ? "ラクマートURLか注文番号を入れてください" : "ラクマートURL");
      inp.title = u || "ラクマートの注文URL（注文番号だけでも可）";
    };
    inp.oninput = () => { inp.dataset.full = inp.value.trim(); sync(); };
    /* 触っているあいだは枝番まで見せる。離れたら短くして見やすくする（v1.14.3） */
    inp.onfocus = () => { inp.value = inp.dataset.full || ""; };
    inp.onblur  = () => { inp.value = orderShown(inp.dataset.full || ""); };
    inp.onchange = () => {
      const at = locatePick(inp.dataset.pickourl);
      if (!at) return;
      const full = inp.value.trim();
      inp.dataset.full = full;
      if ((at.p.orderUrl || "") === full) { sync(); return; }   // 変わっていない（v1.13.3）
      at.p.orderUrl = full;                                     // 打たれたまま持つ（枝番も残す）
      at.it.updatedAt = nowIso();
      sync();
      persistLocal(); markDirty(true);
      buildOrderIndex();
      paintSameOrders();            // 線の引き直し
    };
    /* Enterで下の行の同じ欄へ。上から順に貼っていける（v1.8.0） */
    inp.onkeydown = (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      inp.blur();
      const all = [...root.querySelectorAll("[data-pickourl]")];
      const nx = all[all.indexOf(inp) + (e.shiftKey ? -1 : 1)];
      if (nx) { nx.focus(); nx.select(); }
    };
  });
  root.querySelectorAll("[data-picksales]").forEach((inp) => {
    inp.onchange = () => {
      const at = locatePick(inp.dataset.picksales);
      if (!at) return;
      if ((at.p.sales30 || "") === inp.value.trim()) return;   // 変わっていない（v1.13.3）
      at.p.sales30 = inp.value.trim();
      at.it.updatedAt = nowIso();
      persistLocal(); markDirty(true);
    };
  });
  root.querySelectorAll("[data-pickstatus]").forEach((btn) => {
    const [id, pid, field] = btn.dataset.pickstatus.split("|");
    btn.onclick = () => {
      const at0 = locatePick(`${id}|${pid}`);
      if (!at0) return;
      const list = stList(field);
      openStMenu(btn, list, pickVal(at0.p, field), (v) => {
        const at = locatePick(`${id}|${pid}`);
        if (!at) return;
        if (pickVal(at.p, field) === v) return;      // 同じものを選び直しただけ（v1.13.3）
        setPickVal(at.p, field, v);
        at.it.updatedAt = nowIso();
        holdSave = true;              // 押してもらうまでプッシュしない（v1.6.4）
        /* ライバル状況を赤系にしたら、買付も「買付不可」に合わせる（v1.13.1） */
        const auto = field === "rival" ? autoBuyFromRival(at.p) : null;
        persistLocal(); markDirty(true);
        noteMove(`${id}|${pid}`, at.p, btn);
        const cur = list.find((o) => o.v === v) || list[0];
        btn.className = "st-sel " + cur.cls;
        btn.title = cur.label;
        btn.querySelector(".st-lb").textContent = twoLine(cur.label);
        const row = btn.closest("tr");
        if (auto) {                                  // 同じ行の買付のボタンも描き直す
          const bb = row?.querySelector(`[data-pickstatus$="|buy"]`);
          if (bb) {
            bb.className = "st-sel " + auto.cls;
            bb.title = auto.label;
            bb.querySelector(".st-lb").textContent = twoLine(auto.label);
            noteMove(`${id}|${pid}`, at.p, bb);       // 行き先が変わるなら、その札も付け替える
          }
          toast(`買付を「${auto.label}」にしました`);
        }
        if (row) {                                   // 選び直した直後は描き直さないので、ここで色を当てる
          const t = pickTone(at.p);
          row.classList.toggle("pk-ng",   t === "ng");
          row.classList.toggle("pk-done", t === "done");
          row.classList.toggle("pk-ok",   t === "ok");
        }
      });
    };
  });
  root.querySelectorAll("[data-pickedit]").forEach((b) => {
    b.onclick = () => { editPicks.add(b.dataset.pickedit); renderBody(); };
  });
  root.querySelectorAll("[data-pickcancel]").forEach((b) => {
    b.onclick = () => { editPicks.delete(b.dataset.pickcancel); renderBody(); };
  });
  root.querySelectorAll("[data-picksave]").forEach((b) => {
    const key = b.dataset.picksave;
    const row = root.querySelector(`[data-row="${key}"]`);
    /* quiet=true のときは、欄から離れただけの書き込み。
       打った内容を失わないためのもので、知らせも描き直しもしない（v1.13.2）。 */
    const save = async (quiet) => {
      const at = locatePick(key);
      if (!at) return;
      const { it, p, sec } = at;
      /* 入力欄は data-pf に書き込み先の項目名を持たせている。
         列を非表示にしていると欄自体が無いので、その項目は今の値のままになる */
      const next = {};
      let warn = "";
      /* 打っていない欄は触らない（v1.13.3）。
         ここで全部拾うと、楽天URLの掃除などが「変更」に見えて、
         欄をクリックしただけで「未保存」になってしまう。 */
      row.querySelectorAll("[data-pf]").forEach((el) => {
        if (el.dataset.was != null && el.value === el.dataset.was) return;
        if (el.dataset.sup == null) {
          const v = cleanPickUrl(el.dataset.pf, el.value.trim());
          if (v !== el.value.trim()) el.value = v;                 // 画面の欄も揃える
          next[el.dataset.pf] = v;
          return;
        }
        /* 仕入れ先は [{url,img}] を控えてある。1件目のURLだけ入力欄の値で上書きする */
        const list = safeSup(el);
        if (list.length) list[0] = { ...list[0], url: el.value.trim() };
        else if (el.value.trim()) list.push({ url: el.value.trim(), img: "" });
        const kept = list.filter((o) => o.url);
        const was  = supList(p).length;
        if (was >= 2 && kept.length < was) warn = `仕入れ先URLが ${was}件 → ${kept.length}件 に減ります。`;
        next.suppliers   = kept;
        next.urlSupplier = supUrls(kept);
        next.refImage    = el.dataset.ref || "";
      });
      if (warn) { if (quiet) return; if (!confirm(`${warn}\nこのまま保存しますか？`)) return; }
      if (!next.addedAt) delete next.addedAt;                 // 空の日付は今の値を残す

      const after = { ...p, ...next };
      if (!after.urlAmazon && !after.urlRakuten) {
        if (!quiet) toast("URLを空にはできません", true);
        return;
      }
      /* どれも変わっていないなら、何も書かない（v1.13.3）。
         触っただけで「未保存」になるのを防ぐ */
      const changed = Object.keys(next).some((k) =>
        JSON.stringify(p[k] ?? "") !== JSON.stringify(next[k] ?? ""));
      if (!changed) {
        if (quiet) return;
        /* 欄から離れた時点ですでに書き込まれている場合はここに来る。
           データは正しいので、見た目だけ追いつかせる（日付の帯の並べ直しなど） */
        row.classList.remove("row-dirty");
        renderBody();
        return;
      }

      Object.assign(p, next);
      it.updatedAt = nowIso();
      editPicks.delete(key);

      /* URLがあって画像が空のモールは、裏で取りにいく */
      const need = PICK_SIDES.filter((x) => p[x.url] && !p[x.img]);
      if (quiet) { persistLocal(); markDirty(true); return; }   // 描き直さない（打ちかけを消さない）
      upsert(sec, it);
      toast(need.length ? "商品を更新しました（画像は裏で取得します）" : "商品を更新しました");
      need.forEach((x) => fetchPickImage(sec, it.id, p.id, x.k));
    };
    b.onclick = () => save(false);
    /* いつでも打てる行は、欄から離れた時点でも書いておく。
       保存を押す前にタブを移っても、打った内容が消えないように（v1.13.2） */
    if (row?.classList.contains("row-live")) {
      row.querySelectorAll("[data-pf]").forEach((el) => {
        el.addEventListener("change", () => {
          save(true);
          /* URLなら「↗」とラクマートの札をその場で出す（v1.14.0） */
          if (el.classList.contains("url-main")) repaintUrlCell(el);
        });
      });
    }
    /* Enter で保存、Esc でやめる。
       注文URLの欄だけは、Enterで下の行へ降りる作りを持っているので上書きしない（v1.13.2）。
       v1.22.0 の注文番号の欄（data-ourladd）も、自前の Enter を持っているので外す。
       ここで onkeydown を上書きすると、行ごと作り直されて打った内容が迷子になる。 */
    row.querySelectorAll("input:not([data-pickourl]):not([data-ourladd])").forEach((inp) => {
      inp.onkeydown = (e) => {
        if (e.key === "Enter")  { e.preventDefault(); save(false); }
        /* いつでも打てる行には「やめる」が無い（押すまで保存しない作りではないため） */
        if (e.key === "Escape" && !row.classList.contains("row-live")) {
          e.preventDefault(); editPicks.delete(key); renderBody();
        }
      };
    });
  });
}

/* ===== ランキング一覧（表） ===== */
function rankTable(list) {
  if (!list.length) return "";
  const COLS = colsOf(view);
  const cols = COLS.map((c) => {
    const w = effWidth(c);
    return `<col data-col="${c.key}"${w ? ` style="width:${w}px"` : ""}>`;
  }).join("");
  const heads = COLS.map((c) => {
    const label = colLabel(c);
    if (c.key === "ord") {
      const on = F().sort === "manual";
      return `<th class="c-ord sortable${on ? " on" : ""}" data-sort="manual" ` +
        `title="↑↓ で手動並べ替え。押すと手動⇔自動を切り替えます">${esc(label)}` +
        `${on ? '<span class="sort-mark">手動</span>' : ""}<span class="col-resizer" data-col="ord" title="横に引っぱると幅が変わります（ダブルクリックで既定に戻る）"></span></th>`;
    }
    const on = c.sort && F().sort === c.sort;
    return `<th class="${c.cls}${c.sort ? " sortable" : ""}${on ? " on" : ""}"${c.sort ? ` data-sort="${c.sort}"` : ""}>` +
      `${esc(label)}${c.sort ? sortMark(c.sort) : ""}` +
      `<span class="col-resizer" data-col="${c.key}" title="横に引っぱると幅が変わります（ダブルクリックで既定に戻る）"></span></th>`;
  }).join("");

  /* 行の高さに収まる行数だけ、ジャンル名を折り返して見せる */
  const nameLines = Math.max(1, Math.floor((rowH() - 16) / 19));
  const grp = colGroupOf(view);
  return `${alignStyle(COLS, grp, "table.rank-tbl", "tbody tr.r-main")}<div class="tbl-wrap"><table data-grp="${esc(grp)}" class="grid-tbl rank-tbl${tableEdit ? " editing" : ""}" style="--row-h:${rowH()}px;--name-lines:${nameLines}">
    <colgroup>${cols}</colgroup>
    <thead><tr>${heads}</tr></thead>
    ${widthRow(COLS, grp)}
    <tbody>${list.map(rankRow).join("")}</tbody>
  </table></div>`;
}

/* 列ごとの揃えを nth-child で流し込む（セルの生成箇所を触らずに済む）。
   セルの中身は文字だけでなく、入力欄・画像・flexの塊もあるのでまとめて寄せる。 */
function alignStyle(cols, grp, tableSel, rowSel = "tbody tr") {
  const FLEX = { left: "flex-start", center: "center", right: "flex-end" };
  const rules = cols.map((c, i) => {
    const a = colAlign(c, grp);
    if (!a) return "";
    const n = i + 1;
    const S = `#list ${tableSel}`;
    const cell = `${S} ${rowSel} > td:nth-child(${n})`;
    const ml = a === "left"  ? "0" : "auto";
    const mr = a === "right" ? "0" : "auto";
    return [
      `${S} th:nth-child(${n}),${cell}{text-align:${a}}`,
      `${cell} input,${cell} textarea{text-align:${a}}`,
      `${cell} img,${cell} .thumb,${cell} .pick-thumb{margin-left:${ml};margin-right:${mr}}`,
      `${cell} .ord-cell,${cell} .st-sel{justify-content:${FLEX[a]}}`,
      `${cell} .check-cell{align-items:${FLEX[a]}}`,
      `${cell}.c-img{justify-content:${FLEX[a]}}`,
      `${cell} .src-name,${cell} .r-name{text-align:${a}}`,
    ].join("");
  }).filter(Boolean).join("");
  return rules ? `<style>${rules}</style>` : "";
}

/* ===== 追加した商品（全タブ横断・追加日ごと） ===== */
function addedTable(rows) {
  if (!rows.length) return "";

  const COLS = colsOf(isAdded(view) ? view : "products");
  const cols = COLS.map((c) => {
    const w = colWidth(c, "added");
    return `<col data-col="${c.key}"${w ? ` style="width:${w}px"` : ""}>`;
  }).join("");
  const heads = COLS.map((c) =>
    `<th class="${c.cls}">${esc(colLabel(c))}<span class="col-resizer" data-col="${c.key}" title="横に引っぱると幅が変わります（ダブルクリックで既定に戻る）"></span></th>`).join("");

  /* 追加日ごとにまとめる */
  const groups = [];
  for (const r of rows) {
    const day = r.p.addedAt || "日付なし";
    if (!groups.length || groups.at(-1).day !== day) groups.push({ day, list: [] });
    groups.at(-1).list.push(r);
  }

  const body = groups.map((g) => {
    const d = daysSince(g.day);
    const rel = d === 0 ? "今日" : d === 1 ? "昨日" : d > 1 ? `${d}日前` : "";
    return `<tr class="day-row"><td class="day-cell" colspan="${COLS.length}">
        <span class="day-date">${esc(g.day)}</span>
        ${rel ? `<span class="day-rel">${esc(rel)}</span>` : ""}
        <span class="day-cnt">${g.list.length} 件</span>
      </td></tr>` + g.list.map(addedRow).join("");
  }).join("");

  return `${alignStyle(COLS, "added", "table.added-tbl", "tbody tr:not(.day-row)")}<div class="tbl-wrap"><table data-grp="added" class="grid-tbl pick-tbl added-tbl" style="--pick-row-h:${pRowH()}px">
    <colgroup>${cols}</colgroup>
    <thead><tr>${heads}</tr></thead>
    ${widthRow(COLS, "added")}
    <tbody>${body}</tbody>
  </table></div>`;
}

/* 操作列に［仕入れ先］も出すか（v1.16.1）。
   「対応前」は上から順に見ていく場所なので、基本情報の1つだけに絞る。
   そのほかの商品タブ（買付予定・仕入れ確定・買付済・到着分・全体）は2つとも出す。 */
const hasSupBtn = (key) => isAdded(key) && key !== DIRECT_TAB;

function addedRow(r) {
  const { sec, item: it, p } = r;
  const key = `${it.id}|${p.id}`;
  const side = SEC(sec).side;
  const [AMZ, RAK] = PICK_SIDES;
  /* v1.13.2: 商品側の行はいつも入力できる状態にする。
     「編集」を押させず、何か打ったときだけ操作列に「保存」が出る。 */
  const editing = true;

  /* 出所は2行（1行目＝区分、2行目＝ジャンル名）。
     直接追加の置き場はURLを持たないので、リンクにせず文字のまま出す（v1.16.0）。
     href="" のままだとクリックでページが読み直され、打ちかけが消える。 */
  const srcUrl = mainUrl(it, sec);
  const srcInner = `
      ${side ? `<div><span class="src-side ${SIDE(side).cls}">${esc(SIDE(side).label.replace(/\n/g, " "))}</span></div>` : ""}
      ${sec === DIRECT_SEC ? `<div><span class="src-side sd-direct">直接追加</span></div>` : ""}
      ${sec === DIRECT_SEC ? ""                       /* 置き場の名前も「直接追加」なので重ねない（v1.16.2） */
        : srcUrl
          ? `<a class="src-name" href="${esc(srcUrl)}" target="_blank" rel="noopener noreferrer"
               title="${esc(it.name)}">${esc(it.name)}</a>`
          : `<span class="src-name plain" title="${esc(it.name)}">${esc(it.name)}</span>`}`;
  const srcCell = `<td class="td-src">${srcInner}</td>`;

  const imgCell = (sd) =>
    `<td class="td-img" data-pickimg="${esc(key)}|${sd.k}">${pickThumb(it.id, p, sd.k)}</td>`;
  const urlCell = (sd) => `<td class="td-url">${urlCellHtml(p, sd.url, 52, key)}</td>`;

  /* 列キー → セル。列の並べ替え・非表示にそのまま追従する */
  const cells = editing ? {
    /* 編集中も「出所」はそのまま見せる。追加日はその下に小さく置く
       （v1.1.1まで出所の場所を日付の入力欄で潰していて、見出しと中身が食い違っていた） */
    a_src:   `<td class="td-src">${srcInner}
      <label class="src-date"><span>追加日</span>
        <input class="input-sm pe-date" type="date" data-pf="addedAt" value="${esc(p.addedAt)}" title="追加日">
      </label></td>`,
    /* 画像は見た目が命なので、入力欄ではなく絵のまま出す（v1.13.2）。
       URLは商品URLから自動で取りにいくので、手で打つ場面はほとんどない。 */
    p_aimg:  imgCell(AMZ),
    p_rimg:  imgCell(RAK),
    a_title: `<td class="td-title"><input class="input-sm pe-title" type="text" data-pf="title" value="${esc(p.title)}" placeholder="商品名"></td>`,
    p_aurl:  urlChipCell(p, "urlAmazon"),
    a_arank: rankSrcCell(it, "amazon", sec, p),
    p_rurl:  urlChipCell(p, "urlRakuten"),
    a_rrank: rankSrcCell(it, "rakuten", sec, p),
    p_surl:  urlEditCell(p, "urlSupplier", "仕入れ先URL", key),
    a_sales: `<td class="td-sales"><input class="input-sm pe-sales" type="text" inputmode="numeric" data-pf="sales30" value="${esc(p.sales30)}" placeholder="30日販売数"></td>`,
    p_memo:  memoEditCell(p, key),
    /* v1.18.3: ラクマートURLは押して開くボタン。
       v1.22.0: 買付予定-仕入れ確定／買付済の2タブだけ、下に打ち込み欄を添える */
    p_ourl:  ourlCell(p, canEditOrder(view)),
    ...stCellsFor(p, it.id, "added"),
    a_act:   `<td class="td-acts"><div class="acts-box">
      <button class="btn btn-ghost btn-xs btn-modal" data-detail="${esc(key)}" data-pane="all"
              title="この商品の基本情報をまとめて開く">基本情報</button>
      ${hasSupBtn(view) ? `<button class="btn btn-ghost btn-xs btn-modal" data-detail="${esc(key)}" data-pane="ref"
              title="ライバルの形状画像と仕入れ先を開く">仕入れ先</button>` : ""}
      <button class="btn btn-add btn-xs row-save" data-picksave="${esc(key)}"
              title="この行の変更を保存します">保存</button>
    </div></td>`,
  } : {
    a_src:   srcCell,
    p_aimg:  imgCell(AMZ),
    p_rimg:  imgCell(RAK),
    a_title: `<td class="td-title${p.title ? "" : " none"}">${esc(p.title || "—")}</td>`,
    p_aurl:  urlCell(AMZ),
    a_arank: rankSrcCell(it, "amazon", sec, p),
    p_rurl:  urlCell(RAK),
    a_rrank: rankSrcCell(it, "rakuten", sec, p),
    p_surl:  `<td class="td-url">${urlCellHtml(p, "urlSupplier", 30, key)}</td>`,
    a_sales: `<td class="td-sales">
      <input class="sales-in" type="text" inputmode="numeric" value="${esc(p.sales30)}"
             data-picksales="${esc(key)}" placeholder="—" title="30日販売数">
    </td>`,
    p_memo:  memoCell(p, key),
    p_detail: detailCell(key),
    p_ourl:  ourlCell(p, canEditOrder(view)),
    ...stCellsFor(p, it.id, "added"),
    a_act:   `<td class="td-acts">
      <button class="btn btn-edit btn-xs" data-pickedit="${esc(key)}">編集</button>
      <button class="icon-btn" data-pickdel="${esc(key)}" title="削除">✕</button>
    </td>`,
  };
  const tds = colsOf(isAdded(view) ? view : "products")
    .map((c) => cells[c.key] || `<td class="${c.cls}"></td>`).join("");

  const chkColor = hasField("check")
    ? ((stList("check").find((o) => o.v === pickVal(p, "check")) || {}).color || "gray") : "gray";
  /* v0.93.0: 買付が済んだ行を薄くする処理は廃止（読みにくいのでユーザーの指示で削除）
     v1.13.2: いつでも打てるので data-row も持たせる（保存ボタンの受け口）。
     色の付け方と data-pick はそのまま。 */
  /* v1.18.3: 買付の進み具合で行に色を敷くのは「全体」タブだけにする。
     ほかのタブでは、中のボタン（基本情報・仕入れ先など）の色と喧嘩して読みにくかった。
     どのタブに居るかで進み具合は分かるので、色は要らない。 */
  const tone = view === "allpicks" ? toneCls(p) : "";
  return `<tr class="wk-row row-live bar-${esc(chkColor)}${tone}"
    data-pick="${esc(key)}" data-row="${esc(key)}">${tds}</tr>`;
}

/* 画面が狭いときは、はみ出さないよう全列を比率のまま縮める（横スクロールを出さない） */
/* 枠からはみ出した列は overflow:clip で切られ、触れなくなってしまう。
   はみ出すぶんだけ各列を縮めて必ず収める。
   v1.8.0 まで一覧表（rank-tbl）にしか効いておらず、追加した商品・買付系の表は
   右の「操作」などが画面の外に出たまま戻せなかった。両方に効かせる。 */
function fitColumns() {
  $("list").querySelectorAll(".tbl-wrap:not(.pick-tbl-wrap) > table.grid-tbl")
    .forEach((table) => fitOneTable(table));
}
function fitOneTable(table) {
  const wrap = table.parentElement;
  if (!wrap) return;
  const grp  = table.dataset.grp || colGroupOf(view);
  const COLS = grp === "added" ? colsOf(isAdded(view) ? view : "products") : colsOf(view);
  if (!COLS.length) return;

  const setW = (key, px) => {
    const col = table.querySelector(`col[data-col="${key}"]`);
    if (col) col.style.width = px ? px + "px" : "";
  };
  COLS.forEach((c) => setW(c.key, effWidth(c, grp)));   // いったん素の幅に戻す

  const AUTO_MIN = 90;
  const fixed = COLS.filter((c) => effWidth(c, grp));
  const autos = COLS.length - fixed.length;
  const sum   = fixed.reduce((t, c) => t + effWidth(c, grp), 0);
  const avail = wrap.clientWidth - 2;
  if (sum + autos * AUTO_MIN <= avail) return;          // そのまま収まる

  /* ロックした列と、min を持つ列は縮めない。残りだけで帳尻を合わせる（v1.3.0 / v1.13.2）。

     table-layout:fixed なので、指定した幅の合計が枠を超えると
     ブラウザが「全部まとめて」比例縮小する。つまり合計を枠ぴったりに収めないと、
     縮めないはずのロック列まで一緒に細くなってしまう（v1.13.2で判明）。
     下限（COL_MIN）に当たった列はそこで固定して、残りで割り直す、を何度か繰り返す。 */
  const COL_MIN = 40;
  const keep = new Set(fixed.filter((c) => isLocked(c.key, grp) || c.min).map((c) => c.key));
  let budget  = avail - autos * AUTO_MIN;
  fixed.forEach((c) => { if (keep.has(c.key)) budget -= effWidth(c, grp); });
  let pool = fixed.filter((c) => !keep.has(c.key));
  for (let pass = 0; pass < 6 && pool.length; pass++) {
    const poolW = pool.reduce((t, c) => t + effWidth(c, grp), 0);
    if (poolW <= budget) break;                        // もう収まっている
    const f = budget / poolW;
    const hit = pool.filter((c) => Math.floor(effWidth(c, grp) * f) < COL_MIN);
    if (!hit.length) {                                 // 誰も下限に当たらない → 比率どおりで確定
      pool.forEach((c) => setW(c.key, Math.floor(effWidth(c, grp) * f)));
      return;
    }
    hit.forEach((c) => { setW(c.key, COL_MIN); budget -= COL_MIN; });
    pool = pool.filter((c) => !hit.includes(c));
  }
  /* ここに来たら、下限に当たった列を除いてもまだ収まらない。全部下限にして諦める */
  if (pool.length) {
    const poolW = pool.reduce((t, c) => t + effWidth(c, grp), 0);
    const f = Math.max(0, budget) / (poolW || 1);
    pool.forEach((c) => setW(c.key, Math.max(COL_MIN, Math.floor(effWidth(c, grp) * f))));
  }
}

/* ---------- 表の下に出る幅調整の帯（v1.3.0） ----------
   列管理のモーダルで数字を打つより、実物の列の真下で合わせたほうが早い、という要望。
   表の <tfoot> に1列ずつ「幅 / 左中右 / ロック」を並べる。colgroup と同じ列数なので自然に揃う。 */
let widthMode = false;
const lockSet = (grp) => (ensureCols().lock ||= {})[grp] ||= [];
const isLocked = (key, grp) => lockSet(grp).includes(key);

function widthRow(cols, grp) {
  if (!widthMode) return "";
  const cells = cols.map((c, i) => {
    const w = colWidth(c, grp);
    const al = colAlign(c, grp) || "";
    const lk = isLocked(c.key, grp);
    return `<td class="wadj">
      <div class="wadj-top">
        <button type="button" class="wadj-mv" data-wmv="${esc(c.key)}|left"${i === 0 ? " disabled" : ""}
                title="1つ左へ">←</button>
        <label class="wadj-eye" title="この列を隠す"><input type="checkbox" data-weye="${esc(c.key)}" checked><span></span></label>
        <button type="button" class="wadj-mv" data-wmv="${esc(c.key)}|right"${i === cols.length - 1 ? " disabled" : ""}
                title="1つ右へ">→</button>
      </div>
      <input class="wadj-w" type="number" min="44" max="1600" step="2"
             value="${w || ""}" placeholder="自動" data-wadj="${esc(c.key)}" title="${esc(colLabel(c))} の幅（px）">
      <div class="wadj-al">${ALIGNS.map((a) =>
        `<button type="button" class="${al === a.v ? "on" : ""}" data-wal="${esc(c.key)}|${a.v}"
                 title="${a.label}寄せ">${a.label === "中央" ? "中" : a.label}</button>`).join("")}</div>
      <button type="button" class="wadj-lock${lk ? " on" : ""}" data-wlock="${esc(c.key)}"
              title="${lk ? "画面に合わせた自動縮小をしない" : "この幅で固定する"}">ロック</button>
    </td>`;
  }).join("");
  const hidden = allColsForGrp(grp).filter((c) => colOff(c.key, grp));
  const back = hidden.length
    ? `<tr class="wadj-hidden"><td colspan="${cols.length}">
        <span class="wadj-hid-ttl">隠している列</span>
        ${hidden.map((c) => `<button type="button" class="wadj-hid" data-wshow="${esc(c.key)}|${esc(grp)}"
            title="この列を出す">${esc(colLabel(c))} ＋</button>`).join("")}
      </td></tr>` : "";
  /* 一番右に、枠に対してあとどれだけ使えるかを出す（v1.9.0）。
     合計が枠を超えていると、収めるために自動で縮むので、そのことも知らせる。 */
  const sum = `<tr class="wadj-sum"><td colspan="${cols.length}">
      <span class="wadj-sum-in" data-wsum="${esc(grp)}">—</span></td></tr>`;
  return `<tfoot class="wadj-foot" data-grp="${esc(grp)}"><tr>${cells}</tr>${back}${sum}</tfoot>`;
}

/* 「余り」を数え直して書く。幅を打ち込むたびに呼ぶ */
function paintWidthSum(foot) {
  const el = foot?.querySelector("[data-wsum]"); if (!el) return;
  const grp   = el.dataset.wsum;
  const table = foot.closest("table");
  const wrap  = table?.parentElement; if (!wrap) return;
  const AUTO_MIN = 90;
  let want = 0, autos = 0;
  table.querySelectorAll("colgroup col[data-col]").forEach((col) => {
    const c = allColsForGrp(grp).find((x) => x.key === col.dataset.col);
    const w = c ? effWidth(c, grp) : 0;
    if (w) want += w; else { autos++; want += AUTO_MIN; }
  });
  const avail = wrap.clientWidth - 2;
  const left  = Math.round(avail - want);
  el.classList.toggle("over", left < 0);
  el.textContent = left >= 0
    ? `列の合計 ${Math.round(want)}px ／ 枠 ${Math.round(avail)}px ・ 余り ${left}px${autos ? `（自動の列 ${autos} が残りを使います）` : ""}`
    : `列の合計 ${Math.round(want)}px ／ 枠 ${Math.round(avail)}px ・ ${-left}px はみ出しています（収めるため自動で縮めています）`;
}
/* そのグループの全部の列（非表示も含む）。幅調整の帯で「隠している列」を出すのに使う */
function allColsForGrp(grp) {
  if (grp === "added") return allColsOf(isAdded(view) ? view : "products");
  if (grp.startsWith("pick_")) return allPickColsOf(grp.slice(5));
  return allColsOf(grp);
}

/* 幅調整の帯を配線する。打ち込んだ瞬間に効かせたいので、描き直さずに col を直接いじる */
function bindWidthRow(root) {
  root.querySelectorAll(".wadj-foot").forEach((foot) => {
    const grp = foot.dataset.grp;
    const table = foot.closest("table");
    const setCol = (key, px) => {
      const col = table.querySelector(`col[data-col="${key}"]`);
      if (col) col.style.width = px ? px + "px" : "";
    };
    foot.querySelectorAll("[data-wadj]").forEach((inp) => {
      const apply = () => {
        const key = inp.dataset.wadj;
        const v = parseInt(inp.value, 10);
        if (inp.value === "") { delete layoutOf(grp)[key]?.w; setCol(key, 0); }
        else if (Number.isFinite(v)) {
          const px = Math.max(44, Math.min(1600, v));
          (layoutOf(grp)[key] ||= {}).w = px;
          setCol(key, px);
        }
        saveCols();
        paintWidthSum(foot);          // 余りを数え直す（v1.9.0）
      };
      inp.oninput = apply;
      inp.onchange = apply;
      /* ↑↓キーでも動く（数値入力の標準動作）。Enterで確定 */
      inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } };
    });
    foot.querySelectorAll("[data-wal]").forEach((b) => {
      b.onclick = () => {
        const [key, al] = b.dataset.wal.split("|");
        const box = layoutOf(grp)[key] ||= {};
        if (box.align === al) delete box.align; else box.align = al;
        saveCols(); renderBody();
      };
    });
    foot.querySelectorAll("[data-weye]").forEach((cb) => {
      cb.onchange = () => {
        const key = cb.dataset.weye;
        const list = hideSet(grp);
        if (!cb.checked) { if (!list.includes(key)) list.push(key); }
        else { const i = list.indexOf(key); if (i >= 0) list.splice(i, 1); }
        if (!shownCols(allColsForGrp(grp), grp).length) {        // 全部は隠せない
          const i = list.indexOf(key); if (i >= 0) list.splice(i, 1);
          cb.checked = true; toast("最後の1列は隠せません", true); return;
        }
        saveCols(); renderBody();
      };
    });
    foot.querySelectorAll("[data-wmv]").forEach((b) => {
      b.onclick = () => {
        const [key, dir] = b.dataset.wmv.split("|");
        const list = allColsForGrp(grp).map((c) => c.key);
        const from = list.indexOf(key);
        const to = dir === "left" ? from - 1 : from + 1;
        if (from < 0 || to < 0 || to >= list.length) return;
        list.splice(to, 0, list.splice(from, 1)[0]);
        ensureCols().order[grp] = list;
        saveCols(); renderBody();
      };
    });
    foot.querySelectorAll("[data-wshow]").forEach((b) => {
      b.onclick = () => {
        const [key, g] = b.dataset.wshow.split("|");
        const list = hideSet(g);
        const i = list.indexOf(key);
        if (i >= 0) list.splice(i, 1);
        saveCols(); renderBody();
      };
    });
    foot.querySelectorAll("[data-wlock]").forEach((b) => {
      b.onclick = () => {
        const key = b.dataset.wlock;
        const list = lockSet(grp);
        const i = list.indexOf(key);
        if (i >= 0) list.splice(i, 1); else list.push(key);
        saveCols();
        b.classList.toggle("on", i < 0);
        fitColumns();
      };
    });
    paintWidthSum(foot);
  });
}

let colTab = "";            // 列管理モーダルでいま見ている表（"lab_xxx" なら項目管理）
let colLabShown = "";       // 項目管理をいま描いてある項目
let colTabView = "";        // そのときのタブ（画面のタブを変えたら追従させる）
/* 列管理モーダル（上部の「▦ 列管理」）。表示する列・並び順・項目名・幅・揃え・行の高さ */
function renderColModal() {
  /* グループ＝設定のまとまり。4つとも常に出す（どのタブからでも設定できるように）。
     amazonランキングと楽天ランキングは列キーが同じなので共通、
     楽天ライバル（rivals）・追加した商品（added）・チェックした商品（pick）はそれぞれ別に持つ。 */
  const added = isAdded(view);
  const pickKey = added ? "amazon" : view;
  const all = [
    { grp: "amazon", ttl: "amazonランキング", note: "このタブだけの設定",
      which: "rowH", val: rowH(), def: ROW_H_DEF, cols: allColsOf("amazon") },
    { grp: "rakuten", ttl: "楽天ランキング", note: "このタブだけの設定",
      which: "rowH", val: rowH(), def: ROW_H_DEF, cols: allColsOf("rakuten") },
    { grp: "rivals", ttl: "楽天ライバル", note: "このタブだけの設定",
      which: "rowH", val: rowH(), def: ROW_H_DEF, cols: allColsOf("rivals") },
    ...ROAM_KEYS.map((k) => ({
      grp: "pick_" + k, ttl: SEC(k).label, note: `「${SEC(k).label}」の行を「N件表示」で開いた表`,
      which: "pickRowH", val: pRowH(), def: PROW_H_DEF, cols: allPickColsOf(k),
    })),
    { grp: "added", ttl: "追加した商品", note: "「追加した商品」タブの表",
      which: "pickRowH", val: pRowH(), def: PROW_H_DEF, cols: allColsOf("products") },
  ];
  /* 上のタブで1つ選んで、その表だけを出す */
  const mine = added ? "added" : colGroupOf(view);
  const alsoMine = added ? "" : pickGroupOf(view);           // 開いているタブの「チェックした商品」
  if (colTabView !== view) { colTab = mine; colTabView = view; }        // タブを切り替えたら追従
  const isLab = colTab.startsWith("lab_");                              // 項目管理（選択肢の中身）
  if (!isLab && !all.some((g) => g.grp === colTab)) colTab = mine;
  const cur = isLab ? null : all.find((g) => g.grp === colTab);
  if (cur) cur.now = cur.grp === mine || cur.grp === alsoMine;
  const groups = cur ? [cur] : [];

  const tab = (key, ttl, own) =>
    `<button type="button" class="col-tab${key === colTab ? " on" : ""}${own ? " mine" : ""}"
      data-ctab="${esc(key)}">${esc(ttl)}</button>`;
  const tabRow = (ttl, keys) => `<span class="col-tabs-ttl">${esc(ttl)}</span>` +
    keys.map((k) => {
      const g = all.find((x) => x.grp === k);
      return tab(g.grp, g.ttl, g.grp === mine || g.grp === alsoMine);
    }).join("");
  $("colTabs").innerHTML =
    `<div class="col-tabs-row">${`<span class="col-tabs-ttl">■ 項目管理</span>` +
      ALL_ST_FIELDS().map((f) => tab("lab_" + f.key, stTitle(f.key), false)).join("") +
      `<button type="button" class="col-tab col-tab-add" id="btnFieldAdd" title="項目を増やす">＋ 項目</button>`}</div>` +
    `<div class="col-tabs-row">${tabRow("■ ランキング", ["amazon", "rakuten", "rivals", "added"])}</div>` +
    `<div class="col-tabs-row">${tabRow("■ 展開部分", ROAM_KEYS.map((k) => "pick_" + k))}</div>`;
  $("colTabs").querySelectorAll("[data-ctab]").forEach((b) => {
    b.onclick = () => { colTab = b.dataset.ctab; colLabShown = ""; renderColModal(); };
  });

  /* 項目を増やす */
  $("btnFieldAdd").onclick = () => {
    const f = { key: newFieldKey(), title: "新しい項目" };
    stFields().push(f);
    ensureLabels()[f.key] = NEW_FIELD_OPTS.map((o) => ({ ...o }));
    persistLocal(); markDirty(true);
    colTab = "lab_" + f.key; colLabShown = "";
    renderBody(); renderColModal();
    toast("項目を追加しました");
  };

  /* 項目管理：選択肢の文言と色をここで編集する（設定の🏷ラベルと同じもの） */
  if (isLab) {
    if (colLabShown !== colTab) {          // 入力中に描き直すと打った字が消えるので、同じ項目なら触らない
      $("colModalBody").innerHTML = "";
      renderLabelEditor("colModalBody", colTab.slice(4));
      colLabShown = colTab;
    }
    return;
  }
  colLabShown = "";

  /* 1列＝1行。左から 番号 / 表示 / 項目名 / 幅 / 揃え / 上下 */
  const row = (c, i, list, grp) => {
    const st = colBox(grp, c.key);
    const al = colAlign(c, grp);
    const off = colOff(c.key, grp);
    /* v1.5.0: 表示/並び順/幅/揃え は「↔ 幅調整」（表の下の帯）へ移した。ここは項目名だけ */
    return `<div class="col-row${off ? " off" : ""}" data-col="${esc(c.key)}" data-grp="${esc(grp)}" data-lk="${esc(lkOf(c.key))}">
      <input class="col-name" type="text" maxlength="24" value="${esc(colLabelOf(c.key))}"
             placeholder="${esc(colLabel(c))}"
             title="項目名はどの表でも共通です。空にすると既定の名前に戻ります">
      ${off ? '<span class="col-offmark">いま隠している列</span>' : ""}
    </div>`;
  };

  $("colModalBody").innerHTML = groups.map((g) => {
    const on = g.cols.filter((c) => !colOff(c.key, g.grp)).length;
    return `
    <section class="col-grp${g.now ? " now" : ""}" data-grp="${esc(g.grp)}">
      <h3 class="col-grp-ttl">
        ${g.now ? '<span class="col-grp-now">いま開いている表</span>' : ""}
        <span class="col-grp-note">${esc(g.note)}</span>
        <span class="col-grp-cnt">${g.cols.length} 項目</span>
        <span class="grow"></span>
        <span class="col-rowh">行の高さ
          <input class="col-w" type="number" min="30" max="600" step="4" data-rowh="${g.which}" value="${g.val}" placeholder="${g.def}">
          <span class="col-unit">px</span>
        </span>
        <button type="button" class="btn btn-ghost btn-xs" data-allon="${esc(g.grp)}">全部表示</button>
        <span class="col-grp-hint">表示・並び順・幅・揃えは「↔ 幅調整」から</span>
      </h3>
      <div class="col-rows-head">
        <span>項目名 <em>どの表でも共通</em></span>
      </div>
      <div class="col-rows">${g.cols.map((c, i) => row(c, i, g.cols, g.grp)).join("")}</div>
    </section>`;
  }).join("");

  /* グループの今の並び（非表示も含む全部）を返す */
  const groupCols = (grp) => (groups.find((g) => g.grp === grp) || { cols: [] }).cols;
  /* その行の既定の項目名（名前を消したときに戻す値） */
  const defLabelOf = (rowEl) => {
    const c = groupCols(rowEl.dataset.grp).find((x) => x.key === rowEl.dataset.col);
    return c ? (c.key === "name" ? SEC(view).nameLabel : c.label) : "";
  };
  const reorder = (grp, from, to) => {
    const list = groupCols(grp).map((c) => c.key);
    if (from < 0 || to < 0 || to >= list.length || from === to) return false;
    list.splice(to, 0, list.splice(from, 1)[0]);
    ensureCols().order[grp] = list;
    return true;
  };
  const redraw = () => { saveCols(); renderBody(); renderColModal(); };

  $("colModalBody").querySelectorAll("[data-allon]").forEach((b) => {
    b.onclick = () => {
      const g = b.dataset.allon;
      ensureCols().hide[g] = hideSet(g).filter((k) => !groupCols(g).some((c) => c.key === k));
      redraw();
    };
  });

  $("colModalBody").querySelectorAll("[data-rowh]").forEach((inp) => {
    inp.oninput = () => {
      const which = inp.dataset.rowh;
      const v = parseInt(inp.value, 10);
      ensureCols()[which] = Number.isFinite(v) && v >= 30 ? v : (which === "rowH" ? ROW_H_DEF : PROW_H_DEF);
      /* pickRowH は「追加した商品」と「チェックした商品」で共通なので、もう片方の欄も合わせる */
      $("colModalBody").querySelectorAll(`[data-rowh="${which}"]`).forEach((o) => { if (o !== inp) o.value = inp.value; });
      saveCols(); renderBody();
    };
  });

  $("colModalBody").querySelectorAll(".col-row[data-col]").forEach((cd) => {
    const key = cd.dataset.col;
    const grp = cd.dataset.grp;

    /* 項目名は lk 単位＝表をまたいで共通。他の表の同じ項目の欄も一緒に書き換える */
    const nameIn = cd.querySelector(".col-name");
    nameIn.oninput = (e) => {
      const v = e.target.value.slice(0, 24).trim();
      const lk = cd.dataset.lk;
      if (v) ensureCols().labels[lk] = v; else delete ensureCols().labels[lk];
      $("colModalBody").querySelectorAll(`.col-row[data-lk="${lk}"] .col-name`).forEach((o) => {
        if (o !== e.target) o.value = v || defLabelOf(o.closest(".col-row"));
      });
      /* ドロップダウン項目の列なら、上の「項目管理」タブの名前も直す */
      const fk = stFields().find((f) => fieldCol(f.key, "added") === key || fieldCol(f.key, "pick") === key)?.key;
      if (fk) {
        const t = $("colTabs").querySelector(`[data-ctab="lab_${fk}"]`);
        if (t) t.textContent = stTitle(fk);
      }
      saveCols(); renderBody();
    };
  });
}

function openColModal(show = true) {
  $("colModal").hidden = !show;
  $("btnCols").classList.toggle("on", show);
  if (show) renderColModal();
}
const colModalOpen = () => !$("colModal").hidden;

/* 列幅ドラッグ */
function bindResizers(root) {
  root.querySelectorAll(".col-resizer").forEach((rz) => {
    rz.onclick = (e) => e.stopPropagation();
    rz.onmousedown = (e) => {
      e.preventDefault(); e.stopPropagation();
      const table = rz.closest("table");
      const col   = table.querySelector(`col[data-col="${rz.dataset.col}"]`);
      const startX = e.clientX;
      const startW = col.getBoundingClientRect().width;
      document.body.classList.add("resizing");
      rz.classList.add("dragging");

      /* 引っぱっている間、いま何pxかを指の横に出す（v0.97.0） */
      const tip = document.createElement("div");
      tip.className = "col-wtip";
      document.body.appendChild(tip);
      const paintTip = (ev, px) => {
        const nm = (rz.parentElement?.textContent || "").replace(/\s+/g, " ").trim();
        tip.textContent = `${nm || "幅"}　${px}px`;
        tip.style.left = Math.min(window.innerWidth - 140, ev.clientX + 14) + "px";
        tip.style.top  = Math.max(6, ev.clientY - 30) + "px";
      };
      paintTip(e, Math.round(startW));

      const move = (ev) => {
        const px = Math.max(44, Math.round(startW + ev.clientX - startX));
        col.style.width = px + "px";
        paintTip(ev, px);
      };
      const up = () => {
        document.removeEventListener("mousemove", move);
        document.removeEventListener("mouseup", up);
        document.body.classList.remove("resizing");
        rz.classList.remove("dragging");
        tip.remove();
        const px = parseInt(col.style.width, 10);
        const grp = table.dataset.grp || colGroupOf(view);
        (layoutOf(grp)[rz.dataset.col] ||= {}).w = px;
        saveCols();
        const inp = document.querySelector(`[data-colw="${rz.dataset.col}"]`);
        if (inp) inp.value = px;
      };
      document.addEventListener("mousemove", move);
      document.addEventListener("mouseup", up);
    };
    // ダブルクリックで既定値に戻す
    rz.ondblclick = (e) => {
      e.stopPropagation();
      delete layoutOf(rz.closest("table").dataset.grp || colGroupOf(view))[rz.dataset.col];
      saveCols(); renderBody(); if (colModalOpen()) renderColModal();
    };
  });
}

function rankRow(it, idx = 0, all = []) {
  const d = daysSince(it.checkedAt);
  const stale = d == null || d > STALE_DAYS;
  const open = openRows.has(it.id);
  const cols = colsOf(view);
  const head = mainUrl(it, view);

  const urlCell = (c) => {
    const v = it[c.field] || "";
    const text = isTextMode(it, c.field);
    return tableEdit
      ? `<td class="c-url"><input class="cell-input mono" type="${text ? "text" : "url"}" data-f="${c.field}" data-id="${esc(it.id)}"
             value="${esc(v)}" placeholder="${esc(text ? "文字" : c.label)}"></td>`
      : `<td class="c-url">${urlCellHtml(it, c.field, 42, it.id + "|")}</td>`;
  };

  const cell = (c) => {
    switch (c.key) {
      case "ord": {
        const btn = (dir, mark, label, off) =>
          `<button class="ord-btn" data-move="${esc(it.id)}|${dir}" title="${label}"${off ? " disabled" : ""}>${mark}</button>`;
        return `<td class="c-ord">
            <span class="ord-cell">
              ${btn("up", "↑", "1つ上へ", idx === 0)}
              ${btn("down", "↓", "1つ下へ", idx >= all.length - 1)}
            </span>
          </td>`;
      }
      case "side": {
        const v = SEC(view).side;
        return `<td class="c-side">
            ${stButton(SIDES.map((o) => ({ ...o, cls: o.cls })), v, `data-side="${esc(it.id)}"`, "side-sel")}
          </td>`;
      }
      case "img":
        return tableEdit
          ? `<td class="c-img">
               ${thumbTag(it.image, "eyecatch", it.id)}
               <input class="cell-input img-in" type="url" data-f="image" data-id="${esc(it.id)}" value="${esc(it.image)}" placeholder="画像URL">
             </td>`
          : `<td class="c-img">${thumbTag(it.image, "eyecatch")}</td>`;
      case "name":
        return tableEdit
          ? `<td class="c-name"><input class="cell-input" type="text" data-f="name" data-id="${esc(it.id)}" value="${esc(it.name)}"></td>`
          : `<td class="c-name">${it.name
              ? (head
                  ? `<a class="r-name" href="${esc(head)}" target="_blank" rel="noopener noreferrer" title="${esc(it.name)}">${breadcrumbHtml(it.name)}</a>`
                  : `<span class="r-name" title="${esc(it.name)}">${breadcrumbHtml(it.name)}</span>`)
              : '<span class="dash">—</span>'}</td>`;
      case "name2": {
        const amz = it.urlAmazon || "";
        return tableEdit
          ? `<td class="c-name"><input class="cell-input" type="text" data-f="nameAmazon" data-id="${esc(it.id)}" value="${esc(it.nameAmazon)}"></td>`
          : `<td class="c-name">${it.nameAmazon
              ? (amz && !isTextMode(it, "urlAmazon")
                  ? `<a class="r-name" href="${esc(amz)}" target="_blank" rel="noopener noreferrer" title="${esc(it.nameAmazon)}">${breadcrumbHtml(it.nameAmazon)}</a>`
                  : `<span class="r-name" title="${esc(it.nameAmazon)}">${breadcrumbHtml(it.nameAmazon)}</span>`)
              : '<span class="dash">—</span>'}</td>`;
      }
      case "cat": {
        const list = catList(view);
        if (list.length) return `<td class="c-cat">
            ${stButton(list, it.category || "", `data-cat="${esc(it.id)}"`)}
          </td>`;
        return tableEdit
          ? `<td class="c-cat"><input class="cell-input" type="text" list="rankCatList" data-f="category" data-id="${esc(it.id)}" value="${esc(it.category)}"></td>`
          : `<td class="c-cat">${esc(it.category || "未分類")}</td>`;
      }
      case "note":
        return tableEdit
          ? `<td class="c-note"><textarea class="cell-input cell-area" data-f="checkNote" data-id="${esc(it.id)}" rows="2">${esc(it.checkNote)}</textarea></td>`
          : `<td class="c-note" title="${esc(it.checkNote)}">${it.checkNote ? esc(it.checkNote) : '<span class="dash">—</span>'}</td>`;
      case "check":
        return `<td class="c-check">
            <span class="check-cell${stale ? " stale" : ""}">
              <input type="date" class="check-date" data-checkdate="${esc(it.id)}" value="${esc(it.checkedAt)}">
              <button class="btn btn-ghost btn-xs" data-today="${esc(it.id)}">本日反映</button>
            </span>
          </td>`;
      case "cnt":
        return `<td class="c-cnt">
            <button class="cnt-btn${open ? " on" : ""}" data-expand="${esc(it.id)}">${it.picks.length} 件表示 ${open ? "▲" : "▼"}</button>
          </td>`;
      case "addp":
        /* 入力行を出している間は、同じ場所が赤の「キャンセル」になる */
        return `<td class="c-addp">${addRows.has(it.id)
          ? `<button class="btn btn-cancel btn-xs" data-canceladd="${esc(it.id)}" title="商品の追加をやめる">✕ キャンセル</button>`
          : `<button class="btn btn-add btn-xs" data-addpick="${esc(it.id)}" title="この行に商品URLを追加">＋ 商品</button>`}
          </td>`;
      case "act":
        return tableEdit
          ? `<td class="c-act"><button class="btn btn-ghost btn-xs btn-danger" data-del="${esc(it.id)}">削除</button></td>`
          : `<td class="c-act"><button class="btn btn-ghost btn-xs" data-edit="${esc(it.id)}">編集</button></td>`;
      default:
        return urlCell(c);
    }
  };

  return `<tr class="r-main${open ? " open" : ""}${pinned.has(it.id) ? " is-new" : ""}" data-item="${esc(it.id)}">${cols.map(cell).join("")}</tr>
  ${open ? `<tr class="r-sub"><td colspan="${cols.length}">${pickPanel(it)}</td></tr>` : ""}`;
}

/* サムネのURLから、できるだけ大きい版を組み立てる */
function bigImageUrl(u) {
  let v = String(u || "");
  v = v.replace(/(\/images\/I\/[^./]+)\.[^/]*\.(jpg|jpeg|png|webp)(\?.*)?$/i, "$1._AC_SL1500_.$2");  // Amazon
  v = v.replace(/\?_ex=\d+x\d+/i, "?_ex=1200x1200");                                                   // 楽天
  return v;
}

function openLightbox(src, title, href) {
  if (!src || src.startsWith("data:")) return;
  const big = bigImageUrl(src);
  const img = $("lbImg");
  img.onerror = () => { img.onerror = null; img.src = src; };     // 大きい版が無ければ元に戻す
  img.src = big;
  $("lbTitle").textContent = title || "";
  $("lbLink").href = href || "";
  $("lbLink").hidden = !href;
  $("lightbox").hidden = false;
}
function closeLightbox() {
  $("lightbox").hidden = true;
  $("lbImg").removeAttribute("src");
}

function thumbTag(src, cls, id) {
  const mark = id ? ` data-thumb="${esc(id)}"` : "";
  return src
    ? `<img class="thumb ${cls}"${mark} src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" title="${esc(src)}"
           onerror="this.onerror=null;this.classList.add('broken');this.src='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'">`
    : `<span class="thumb ${cls} none"${mark}></span>`;
}

/* サムネ1枚。side は "amazon" / "rakuten" */
/* 行の色。赤系が1つでもあれば「見送り寄り」で赤、
   ぜんぶ青系なら「買い寄り」で青（v0.96.1）。それ以外は色を付けない。
   灰色（未調査・未判定）が1つでも残っていれば青にはしない＝まだ判断が済んでいないため。 */
const NG_COLORS = new Set(["red", "pink"]);
const OK_COLORS = new Set(["blue", "teal"]);
const DONE_COLORS = new Set(["green"]);          // 買付が緑＝買い終わった（v1.4.0）
function pickTone(p) {
  const fs = stFields();
  if (!fs.length) return "";
  let allOk = true, done = false, dead = false;
  for (const f of fs) {
    const cur = stList(f.key).find((o) => o.v === pickVal(p, f.key));
    if (cur && NG_COLORS.has(cur.color)) return "ng";          // 赤が最優先
    if (f.key === "buy" && cur) {
      if (DONE_COLORS.has(cur.color)) done = true;
      /* v1.18.5: 到着後破棄分。灰色でも「色なし」には落とさない。
         落とすと対応前タブへ戻ってきてしまう */
      else if (buySets().dumped.has(cur.v)) dead = true;
    }
    if (!cur || !OK_COLORS.has(cur.color)) allOk = false;
  }
  if (dead) return "off";                                      // 終わったもの（灰）
  if (done) return "done";                                     // 次に「買付済」の緑
  return allOk ? "ok" : "";
}
const toneCls = (p) => { const t = pickTone(p); return t ? " pk-" + t : ""; };
/* 旧名（赤かどうかだけ見たいとき用） */
const pickAlert = (p) => pickTone(p) === "ng";

/* メモ欄（v0.97.0）。行の中で直接書けて、欄から離れた時点で保存する。
   高さは行の高さに合わせて伸びる（列管理の「行の高さ」で2行にも3行にもなる）。 */
const detailCell = (key) => `<td class="td-detail">
  <button class="btn btn-ghost btn-xs btn-detail" data-detail="${esc(key)}"
          title="ライバルの形状画像と仕入れ先を開く">確認</button></td>`;
/* 注文URL（v1.8.0）。打てる入力欄のまま、入っていれば右の ↗ で開ける。
   表編集を待たずに、上から順にタブで降りながら貼っていける。 */
/* ラクマートURLの列（v1.18.3）。楽天商品URLと同じく、入力欄をやめて押して開くボタンに。
   出すのは枝番より前の注文番号（2026061714291228-2147 → 2026061714291228）。
   打ち替えは基本情報の窓で。 */
/* セルの中身だけ。打ったあとにここだけ貼り替えるので、td とは分けてある（v1.22.0） */
const ourlInner = (p, edit) => {
  const all = urlListOf(p, "orderUrl");
  if (!all.length && !edit) return `<span class="dash">—</span>`;
  const chips = all.map((v) => {
    const no = orderNoOf(v) || orderShown(v) || "注文";
    const go = orderLink(v);
    /* 同じ注文番号が他にもあれば、下に線を引く。色は注文日ごと（v1.13.2） */
    const same = orderNoOf(v) ? (orderCount.get(orderNoOf(v)) || 0) : 0;
    const col  = same >= 2 ? orderColor(v) : "";
    const cls  = `url-chip ourl-chip${col ? " same-order" : ""}`;
    const tip  = (v || "") + (same >= 2 ? `\n同じ注文がほかに${same - 1}件あります（${orderDay(v)}の注文）` : "");
    return go
      ? `<a class="${cls}" href="${esc(go)}" target="_blank" rel="noopener noreferrer"
           data-full="${esc(v)}" title="${esc(tip)}"${col ? ` style="--order-c:${esc(col)}"` : ""}
           >${esc(no)}<span class="url-chip-go">↗</span></a>`
      : `<span class="${cls} off" title="${esc(tip)}">${esc(no)}</span>`;
  }).join("");
  const box = all.length ? `<div class="url-chips">${chips}</div>` : "";
  if (!edit) return box;
  /* 打ち込み用の欄を1つだけ下に添える。入れて離れると、上のボタンに加わる */
  return `${box}<input class="input-sm ourl-in" type="text" data-ourladd="1"
    placeholder="${all.length ? "もう1件（注文番号 / URL）" : "注文番号 / URL"}"
    title="注文番号かURLを入れて、欄から離すと保存します">`;
};
const ourlCell = (p, edit = false) => `<td class="td-ourl">${ourlInner(p, edit)}</td>`;

/* 注文番号を1件足す（v1.22.0）。打ち終わった欄だけを貼り替えるので、
   ほかの行で打ちかけのものは消えない。同じ注文の色線は全部の行で引き直す。 */
function bindOrderAdd(root) {
  root.querySelectorAll("[data-ourladd]").forEach((inp) => {
    inp.onchange = () => {
      const key = inp.closest("[data-pick]")?.dataset.pick;
      const at  = key ? locatePick(key) : null;
      const v   = inp.value.trim();
      if (!at || !v) { inp.value = ""; return; }
      const list = urlListOf(at.p, "orderUrl");
      if (list.includes(v)) { toast("その注文はもう入っています", true); inp.value = ""; return; }
      setUrlList(at.p, "orderUrl", [...list, v]);
      at.it.updatedAt = nowIso();
      persistLocal(); markDirty(true);
      inp.value = "";                      // 貼り替えの前に空にする（打ちかけとして拾われないように）
      repaintOrderCells();
      toast(`注文番号を入れました（${orderNoOf(v) || v}）`);
    };
    /* Enter でそのまま確定（行の保存は横取りしない） */
    inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } };
  });
}
/* ラクマートURLの列だけを貼り替える。同じ注文の色線もここで数え直す */
function repaintOrderCells() {
  buildOrderIndex();
  const edit = canEditOrder(view);
  document.querySelectorAll(".added-tbl tbody tr[data-pick]").forEach((tr) => {
    const td = tr.querySelector(".td-ourl");
    if (!td) return;
    const at = locatePick(tr.dataset.pick);
    if (!at) return;
    const half = td.querySelector("[data-ourladd]")?.value || "";   // 打ちかけは残す
    td.innerHTML = ourlInner(at.p, edit);
    const inp = td.querySelector("[data-ourladd]");
    if (inp) inp.value = half;
  });
  bindOrderAdd(document);
  bindUrlTips(document);
}

/* その商品を拾った元の一覧行（親）から、ランキングのジャンル名とURLを出す（v1.12.0）。
   商品に写し取らず、そのつど親を見ている。元のURLを直せばこちらも一緒に直る。 */
/* v1.16.1: その商品を拾ってきた狩り場の列には、そのタブの色で下線を引く。
   amazonランキング＝青 / 楽天ランキング＝緑 / 楽天ライバル＝紫。
   どの列に引くかは、出所タブの基準モール（sideKeyOf）で決める
   ＝ライバルは楽天基準なので「楽天ライURL」の側に出る。直接追加は引かない。 */
function fromSrcCls(side, fromSec) {
  const s = fromSec ? SEC(fromSec) : null;
  if (!s || !s.side || sideKeyOf(fromSec) !== side) return "";
  return "src-mark " + SIDE(s.side).cls.replace("sd-", "from-");
}
function rankSrcCell(it, side, fromSec, p) {
  /* v1.16.4: 商品そのものにランキングURLが入っていれば、そちらを優先する。
     「＋ 商品追加」で直に足した商品は元の行を持たないので、これが唯一の出どころ。 */
  const own     = p ? (side === "amazon" ? p.rankAmazon : p.rankRakuten) || "" : "";
  const ownName = p ? (side === "amazon" ? p.rankNameAmazon : p.rankNameRakuten) || "" : "";
  const url  = own || (side === "amazon" ? it.urlAmazon  : it.urlRakuten);
  /* v1.16.5: 商品に名前が入っていればそれを出す。無ければ元の行の名前（元の行も使っていなければURL） */
  const name = ownName || (own ? "" : (side === "amazon" ? it.nameAmazon : it.name));
  if (!url && !name) return `<td class="td-rank"><span class="dash">—</span></td>`;
  const text = name || prettyUrl(url, 40);
  const mk   = fromSrcCls(side, fromSec);
  const tip  = [name, url, mk ? "（この商品はここから拾いました）" : ""].filter(Boolean).join("\n");
  const body = url
    ? `<a class="rank-src" href="${esc(url)}" target="_blank" rel="noopener noreferrer"
         title="${esc(tip)}">${esc(text)}</a>`
    : `<span class="rank-src none" title="${esc(tip)}">${esc(text)}</span>`;
  return `<td class="td-rank">${mk ? `<span class="${mk}">${body}</span>` : body}</td>`;
}

/* メモ（v1.14.0）
   表では読むだけ。押すと小さな窓が開いて、そこで打つ。
   列の中の小さな欄だと長い文が打てず、かといって列を広げると他が狭くなるため。
   短ければそのまま出し、入りきらないぶんは「＋N文字」で知らせる。 */
const MEMO_PEEK = 60;                                  // この文字数までは、そのまま見せる

function memoBox(text, attrs) {
  const t = String(text || "");
  const over = Math.max(0, [...t].length - MEMO_PEEK);
  const head = over ? [...t].slice(0, MEMO_PEEK).join("") + "…" : t;
  return `<td class="td-memo">
    <button type="button" class="memo-open${t ? "" : " empty"}" ${attrs}
            title="${esc(t || "メモを書く")}">
      <span class="memo-peek">${t ? esc(head).replace(/\n/g, "<br>") : "—"}</span>
      ${over ? `<span class="memo-more">＋${over}文字</span>` : ""}
    </button></td>`;
}
const memoCell     = (p, key) => memoBox(p.memo, `data-memo="${esc(key)}"`);
const memoEditCell = (p, key) => memoBox(p.memo, `data-memo="${esc(key || "")}"`);

/* ---------- メモの小窓（v1.14.0） ----------
   セルを押すと、その場に開く。モーダルほど大げさにせず、画面を覆わない。
   打ったそばから書き込むので、閉じ忘れても消えない。 */
let memoClose = null;
function closeMemo() { if (memoClose) { memoClose(); memoClose = null; } }

function openMemo(btn) {
  closeMemo();
  const key = btn.dataset.memo;
  const at  = locatePick(key);
  if (!at) return;
  const box = $("memoPop");
  const ta  = $("memoText");
  $("memoTtl").textContent = at.p.title || "（名前なし）";
  ta.value = at.p.memo || "";
  box.hidden = false;

  /* 押したセルの下に出す。画面からはみ出すときは上か内側へ寄せる */
  const r = btn.getBoundingClientRect();
  const w = box.offsetWidth, h = box.offsetHeight;
  let left = Math.min(Math.max(8, r.left), window.innerWidth  - w - 8);
  let top  = r.bottom + 6;
  if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
  box.style.left = left + "px";
  box.style.top  = top  + "px";
  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);

  const write = () => {
    const now = locatePick(key);
    if (!now) return;
    if ((now.p.memo || "") === ta.value) return;        // 変わっていなければ何もしない
    now.p.memo = ta.value;
    now.it.updatedAt = nowIso();
    persistLocal(); markDirty(true);
  };
  let timer = null;
  const later = () => { clearTimeout(timer); timer = setTimeout(write, 400); };
  ta.oninput = later;
  ta.onkeydown = (e) => {
    if (e.key === "Escape") { e.preventDefault(); closeMemo(); }
    /* Enterは改行。Ctrl/⌘+Enterで閉じる */
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); closeMemo(); }
  };
  const onDown = (e) => { if (!box.contains(e.target) && e.target !== btn) closeMemo(); };
  setTimeout(() => document.addEventListener("mousedown", onDown), 0);

  memoClose = () => {
    clearTimeout(timer);
    write();
    box.hidden = true;
    ta.oninput = null; ta.onkeydown = null;
    document.removeEventListener("mousedown", onDown);
    renderBody();                                        // セルの見た目を更新
  };
}

/* 商品1件ぶんの「項目」のセル。列キー → セル で返す */
function stCellsFor(p, itemId, where) {
  const out = {};
  for (const c of stCols(where)) {
    out[c.key] = `<td class="${c.cls}">${stButton(stList(c.field), pickVal(p, c.field),
      `data-pickstatus="${esc(itemId)}|${esc(p.id)}|${esc(c.field)}"`)}</td>`;
  }
  return out;
}

function pickThumb(itemId, p, side) {
  const sd = PSIDE(side);
  const key = `${itemId}|${p.id}|${sd.k}`;
  if (imgBusy.has(key))
    return `<span class="pick-thumb busy" title="画像を取得しています">取得中</span>`;
  const src = p[sd.img];
  if (src)
    return `<img class="pick-thumb" src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer"
           title="${esc(src)}"
           onerror="this.onerror=null;this.classList.add('broken');this.src='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'">`;
  if (!p[sd.url])
    return `<span class="pick-thumb none" title="${esc(sd.label)}のURLがありません"></span>`;
  return `<button class="pick-thumb none" data-pickretry="${esc(key)}"
              title="クリックすると${esc(sd.label)}の画像をもう一度取りにいきます"></button>`;
}

function pickPanel(it) {
  const pickGrp = pickGroupOf(view);
  const cols = pickColsOf(view);
  const sd = PSIDE(sideKeyOf(view));                                  // このタブの基準側
  const od = PSIDE(sd.k === "amazon" ? "rakuten" : "amazon");         // もう片方

  const picks = it.picks
    .slice()
    .sort((a, b) => (b.addedAt || "").localeCompare(a.addedAt || ""))   // 同じ日なら追加が新しい順
    .map((p) => {
      const key = `${it.id}|${p.id}`;
      const editing = editPicks.has(key);
      const imgCell = (x) =>
        `<td class="td-img" data-pickimg="${esc(key)}|${x.k}">${pickThumb(it.id, p, x.k)}</td>`;
      const urlCell = (x) => `<td class="td-url">${urlCellHtml(p, x.url, 62, key)}</td>`;
      const imgEdit = (x) =>
        `<td class="td-img"><input class="input-sm pe-image" type="url" data-pf="${x.img}" value="${esc(p[x.img])}" placeholder="${esc(x.label)}画像"></td>`;
      const urlEdit = (x) => urlEditCell(p, x.url, `${x.label}のURL  https://…`);

      /* 列キー → セル。列の並べ替え・非表示にそのまま追従する */
      const cells = editing ? {
        p_date:  `<td class="td-date"><input class="input-sm pe-date" type="date" data-pf="addedAt" value="${esc(p.addedAt)}"></td>`,
        p_title: `<td class="td-title"><input class="input-sm pe-title" type="text" data-pf="title" value="${esc(p.title)}" placeholder="商品名"></td>`,
        [sd.imgCol]: imgEdit(sd),
        [sd.urlCol]: urlEdit(sd),
        [od.imgCol]: imgEdit(od),
        [od.urlCol]: urlEdit(od),
        p_surl:  urlEditCell(p, "urlSupplier", "仕入れ先のURL  https://…"),
        a_sales: `<td class="td-sales"><input class="input-sm pe-sales" type="text" inputmode="numeric" data-pf="sales30" value="${esc(p.sales30)}" placeholder="30日販売数"></td>`,
        p_memo:  memoEditCell(p, key),
        p_detail: detailCell(key),
        ...stCellsFor(p, it.id, "pick"),
        p_act:   `<td class="td-acts">
          <button class="btn btn-add btn-xs" data-picksave="${esc(key)}">保存</button>
          <button class="icon-btn" data-pickcancel="${esc(key)}" title="やめる">↩</button>
        </td>`,
      } : {
        p_date:  `<td class="td-date">${esc(p.addedAt || "—")}</td>`,
        p_title: `<td class="td-title${p.title ? "" : " none"}">${esc(p.title || "—")}</td>`,
        [sd.imgCol]: imgCell(sd),
        [sd.urlCol]: urlCell(sd),
        [od.imgCol]: imgCell(od),
        [od.urlCol]: urlCell(od),
        p_surl:  `<td class="td-url">${urlCellHtml(p, "urlSupplier", 30, key)}</td>`,
        a_sales: `<td class="td-sales">
          <input class="sales-in" type="text" inputmode="numeric" value="${esc(p.sales30)}"
                 data-picksales="${esc(key)}" placeholder="—" title="30日販売数">
        </td>`,
        p_memo:  memoCell(p, key),
        p_detail: detailCell(key),
        ...stCellsFor(p, it.id, "pick"),
        p_act:   `<td class="td-acts">
          <button class="btn btn-edit btn-xs" data-pickedit="${esc(key)}">編集</button>
          <button class="icon-btn" data-pickdel="${esc(key)}" title="削除">✕</button>
        </td>`,
      };
      const tds = cols.map((c) => cells[c.key] || `<td class="${c.cls}"></td>`).join("");
      return editing
        ? `<tr class="pick-editing" data-row="${esc(key)}">${tds}</tr>`
        : `<tr class="${toneCls(p).trim()}" data-pick="${esc(key)}">${tds}</tr>`;
    }).join("");

  /* 「＋ 商品」の画像欄（v0.95.0）。商品URLを入れれば画像は裏で自動取得されるので、
     既定では入力欄を出さず「URLから自動取得」の札を見せる。押したときだけ手入力に変わる。 */
  const autoImg = (cls, label) => `<td class="td-img">
    <button type="button" class="img-auto" data-imgauto="${esc(cls)}"
            title="${esc(label)}の画像は商品URLから自動で取得します。押すと手入力に切り替わります">
      <span class="img-auto-ico">🔄</span><span class="img-auto-tx">URLから<br>自動取得</span>
    </button>
    <input class="input-sm ${esc(cls)}" type="url" placeholder="${esc(label)}画像URL" hidden>
  </td>`;

  /* 「＋ 商品」の空行。操作は ふつうの行の［編集］［✕］ と同じ並びで、
     ［追加］の右に［✕＝キャンセル］（v1.10.1） */
  const NEW_ACTS = `<button class="btn btn-add btn-xs pick-add" type="button">追加</button>
    <button class="icon-btn pick-cancel" type="button"
            title="キャンセル（入力をやめて、この行を閉じます）">✕</button>`;
  const newCells = {
    p_date:  `<td class="td-date"><input class="input-sm pick-added" type="date" value="${esc(today())}"></td>`,
    p_title: `<td class="td-title"><input class="input-sm pick-title" type="text" placeholder="商品名"></td>`,
    [sd.imgCol]: autoImg("pick-image", sd.label),
    [sd.urlCol]: `<td class="td-url"><input class="input-sm pick-url" type="url" placeholder="${esc(sd.label)}の商品URL  https://…"></td>`,
    [od.imgCol]: autoImg("pick-image2", od.label),
    [od.urlCol]: `<td class="td-url"><input class="input-sm pick-url2" type="url" placeholder="${esc(od.label)}の商品URL（任意）"></td>`,
    p_surl:  `<td class="td-url"><div class="url-cell">
      <input class="input-sm pick-url3 url-main" type="url" placeholder="仕入れ先URL（任意）" data-sup="[]" data-ref="">
      <span class="url-tools"><button type="button" class="url-multi" data-multiedit="urlSupplier"
        title="仕入れ先URLを複数入れる・画像を見る">複数</button></span>
    </div></td>`,
    a_sales: `<td class="td-sales"><input class="input-sm pick-sales" type="text" inputmode="numeric" placeholder="30日販売数"></td>`,
    p_memo:  `<td class="td-memo"><textarea class="memo-in pick-memo" rows="2" placeholder="メモ（任意）"></textarea></td>`,
    p_act:   `<td class="td-acts">${NEW_ACTS}</td>`,
  };
  let newRow = "";
  if (addRows.has(it.id)) {
    const tds = cols.map((c) => newCells[c.key] || `<td class="${c.cls}"></td>`);
    /* 「操作」列を非表示にしていると追加ボタンの居場所が無くなるので、最後の列に置く */
    if (!cols.some((c) => c.key === "p_act") && tds.length) {
      tds[tds.length - 1] = `<td class="${cols[cols.length - 1].cls}">${NEW_ACTS}</td>`;
    }
    newRow = `<tr class="pick-new" data-for="${esc(it.id)}">${tds.join("")}</tr>`;
  }

  return `<section class="pick-block">
    <div class="pick-hdr">
      <span class="pick-hdr-ttl">チェックした商品</span>
      <span class="pick-hdr-cnt">${it.picks.length} 件</span>
      <button class="pick-close" data-rowclose="${esc(it.id)}"
              title="この行の商品欄を閉じます">✕　閉じる</button>
    </div>

    ${alignStyle(cols, pickGrp, "table.pick-tbl:not(.added-tbl)")}
    <div class="pick-tbl-wrap"><table data-grp="${esc(pickGrp)}" class="pick-tbl" style="--pick-row-h:${pRowH()}px">
      <colgroup>${cols.map((c) => {
        const w = colWidth(c, pickGrp);
        return `<col data-col="${c.key}"${w ? ` style="width:${w}px"` : ""}>`;
      }).join("")}</colgroup>
      <thead><tr>${cols.map((c) => `<th class="${c.cls}">${esc(colLabel(c))}<span class="col-resizer" data-col="${c.key}" title="横に引っぱると幅が変わります（ダブルクリックで既定に戻る）"></span></th>`).join("")}</tr></thead>
      ${widthRow(cols, pickGrp)}
      <tbody>
        ${newRow}
        ${picks}
        ${!it.picks.length && !addRows.has(it.id) ? `<tr><td class="pick-empty" colspan="${cols.length}">まだありません。右の「＋ 商品」から追加できます。</td></tr>` : ""}
      </tbody>
    </table></div>

    <div class="pick-foot">
      <button class="pick-close" data-rowclose="${esc(it.id)}"
              title="この行の商品欄を閉じます">✕　チェックした商品を閉じる</button>
    </div>
  </section>`;
}

/* ヘッダーの実高さをCSS変数へ（表の見出しをこの下に貼り付けるため） */
let headRO = null;
function syncHeadH() {
  const h = document.querySelector(".app-header");
  if (!h) return;
  /* 切り上げる。切り捨てると小数ぶんのすき間から下の行が1px覗く（v1.5.1） */
  document.documentElement.style.setProperty("--head-h", Math.ceil(h.getBoundingClientRect().height) + "px");
}
function watchHeadH() {
  syncHeadH();
  const h = document.querySelector(".app-header");
  if (!h || headRO || typeof ResizeObserver === "undefined") return;
  headRO = new ResizeObserver(() => syncHeadH());
  headRO.observe(h);
}

function renderAll() {
  applySecTheme();
  renderNav(); renderSecBand(); renderToolbar(); renderBody();
  if (colModalOpen()) renderColModal();            // タブで項目が変わるので追従させる
  syncHeadH();
}

/* =========================================================
   編集モーダル
   ========================================================= */
/* ページからジャンル名を取り込む。取れなければ何もしない（手入力はいつでもできる） */
let genreBusy = false;
const GENRE_UI = {
  urlRakuten: { url: "rUrlRak", name: "rName",  btn: "btnGenre",    label: "楽天URLから取得",     via: "楽天" },
  urlAmazon:  { url: "rUrlAmz", name: "rName2", btn: "btnGenreAmz", label: "Amazon URLから取得", via: "Amazon" },
};
async function fillGenre(field, force) {
  const ui = GENRE_UI[field];
  if (genreBusy || !ui || !autoGenreTab(view)) return;
  if ($(ui.btn).hidden) return;
  const url = $(ui.url).value.trim();
  if (!url || isTextMode(entry, field)) return;
  if (!force && $(ui.name).value.trim()) return;          // 自動は空のときだけ
  const btn = $(ui.btn);
  const ph  = $(ui.name).placeholder;
  genreBusy = true;
  btn.disabled = true; btn.textContent = "取得中…";
  $(ui.name).placeholder = `${ui.via}のページから取得中…`;
  const name = await fetchGenre(url);
  genreBusy = false;
  btn.disabled = false; btn.textContent = ui.label;
  $(ui.name).placeholder = ph;
  if (name) { $(ui.name).value = name; toast(`ジャンル名を取り込みました：${name}`); }
  else if (force) toast("ジャンル名が取れませんでした。手で入れてください", true);
}

/* ---------- ジャンル名の一括取得（v0.88.0） ----------
   いま出ている行のうち、ジャンル名が空（表では「—」）のものだけを対象にする。
   すでに入っている名前は絶対に上書きしない。中継サービスは連打すると 429 を返すので、
   同時2本・1本ごとに間を空けて、連続で落ちたら途中で止める。 */
const GENRE_FIELDS = { urlRakuten: "name", urlAmazon: "nameAmazon" };
let genreAllBusy = false, genreAllStop = false;

/* 空のジャンル名 → 取りにいく対象の一覧 */
function genreAllTargets() {
  if (!autoGenreTab(view)) return [];
  const fields = urlFieldsOf(view);
  const out = [];
  for (const it of visibleItems()) {
    for (const f of ["urlRakuten", "urlAmazon"]) {
      if (!fields.includes(f)) continue;
      const target = GENRE_FIELDS[f];
      if ((it[target] || "").trim()) continue;          // 入っているものは触らない
      const url = (it[f] || "").trim();
      if (!url || isTextMode(it, f)) continue;          // 文字モードの欄はURLではない
      out.push({ id: it.id, sec: view, field: f, target, url });
    }
  }
  return out;
}

function paintGenreAllBtn(text) {
  const b = $("btnGenreAll");
  if (!b) return;
  b.textContent = text || "⟳ ジャンル一括取得";
  b.classList.toggle("btn-danger", genreAllBusy);
  b.title = genreAllBusy ? "押すと途中で止める"
    : "ジャンル名が空（—）の行だけ、URLのページから一括で取り込む";
}

async function runGenreAll() {
  if (genreAllBusy) { genreAllStop = true; paintGenreAllBtn("⟳ 止めています…"); return; }
  const jobs = genreAllTargets();
  if (!jobs.length) { toast("空のジャンル名はありません"); return; }

  genreAllBusy = true; genreAllStop = false;
  let done = 0, got = 0, miss = 0, streak = 0, stopped = "";
  paintGenreAllBtn(`⟳ 0/${jobs.length}　■止める`);

  const write = (j, name) => {
    const cur = itemsOf(j.sec).find((x) => x.id === j.id);
    if (!cur || (cur[j.target] || "").trim()) return false;   // 走っている間に入っていたら触らない
    cur[j.target] = name; cur.updatedAt = nowIso();
    return true;
  };

  let next = 0;
  const worker = async () => {
    while (next < jobs.length && !genreAllStop && !stopped) {
      const j = jobs[next++];
      let name = "";
      try { name = await fetchGenre(j.url); } catch { name = ""; }
      done++;
      if (name) { if (write(j, name)) got++; streak = 0; }
      else { miss++; streak++; }
      paintGenreAllBtn(`⟳ ${done}/${jobs.length}　■止める`);
      if (streak >= 6) { stopped = "中継サービスが応答しません。時間をおいて試してください"; break; }
      await new Promise((r) => setTimeout(r, 400));           // 中継をいたわる
    }
  };
  await Promise.all([worker(), worker()]);

  const byUser = genreAllStop;
  genreAllBusy = false; genreAllStop = false;
  paintGenreAllBtn();
  if (got) { persistLocal(); markDirty(true); }
  renderAll();
  if (stopped)      toast(`${got}件入れたところで中断しました。${stopped}`, true);
  else if (byUser)  toast(`途中で止めました（${got}件入れました。残りはもう一度押せば続きから）`);
  else toast(`ジャンル名を ${got}件 入れました${miss ? `（取れなかった ${miss}件はそのまま）` : ""}`, !got);
}

/* URL欄の「文字 / URL」。切り替えると入力欄の型と entry.modes が変わる */
const URL_MODE_UI = {
  url:        { box: "mUrl",    input: "rUrl",    ph: "https://…" },
  urlAmazon:  { box: "mUrlAmz", input: "rUrlAmz", ph: "https://www.amazon.co.jp/…" },
  urlRakuten: { box: "mUrlRak", input: "rUrlRak", ph: "https://ranking.rakuten.co.jp/…" },
};
/* v0.99.0: 「文字 / URL」の切り替えは廃止。切替UIは出さず、
   旧データで文字扱いになっている欄だけ、入力欄の型をそれに合わせる。 */
function paintUrlMode(field) {
  const ui = URL_MODE_UI[field];
  if (!ui) return;
  if ($(ui.box)) $(ui.box).innerHTML = "";
  const text = isTextMode(entry, field);
  $(ui.input).type = text ? "text" : "url";
  $(ui.input).placeholder = text ? "文字（URL以外の覚え書き）" : ui.ph;
}
function openRank(item) {
  isNew = !item;
  entry = item
    ? JSON.parse(JSON.stringify(item))
    : { id: uid(), name: "", category: "", image: "", url: "", urlAmazon: "", urlRakuten: "",
        checkNote: "", checkedAt: today(), picks: [],
        createdAt: nowIso(), updatedAt: nowIso() };

  /* URL欄はタブごとに本数と並びが変わる（amazon基準 = Amazon→楽天 / 楽天基準 = 楽天→Amazon） */
  const fields = urlFieldsOf(view);
  const FIELD_BOX = { url: "fUrl", urlAmazon: "fUrlAmz", urlRakuten: "fUrlRak" };
  $("rankModalBox").classList.toggle("modal-xwide", fields.length > 1);

  /* 区分タブ（amazon基準 / 楽天基準）はカテゴリの代わりに区分ドロップダウン */
  const side = SEC(view).side;
  $("fSide").hidden = !side;
  if (side) {
    $("rSide").innerHTML = sideOptions(side);
    $("rSide").value = side;
    $("rSide").className = "side-sel side-sel-lg " + SIDE(side).cls;
  }

  /* URL欄の見出しは、表の列と同じ出どころにする（v1.17.3）。
     「楽天 URL」では何のURLか分からないので、タブに合わせて
     amazonランキングURL / 楽天ランキングURL / 楽天ショップURL（ライバル）と出す。
     項目管理で付け直した名前があれば、そちらが優先される。 */
  const urlLab = (f) => colLabel(URL_COLS[f], view);
  $("rUrlAmzLab").textContent = urlLab("urlAmazon");
  $("rUrlRakLab").textContent = urlLab("urlRakuten");

  /* URL → そのモールのジャンル名、の順に並べ直す */
  const NAME_BOX = { urlRakuten: "fName", url: "fName", urlAmazon: "fName2" };
  const urlWrap = $("rUrlFields");
  [...Object.values(FIELD_BOX), "fName", "fName2"].forEach((id) => { $(id).hidden = true; });
  fields.forEach((f) => {                                // 並び順もタブに合わせる
    const box = $(FIELD_BOX[f]);
    box.hidden = false;
    urlWrap.appendChild(box);
    const nb = NAME_BOX[f];
    if (nb) { $(nb).hidden = false; urlWrap.appendChild($(nb)); }
  });
  if ($("fName").hidden) { $("fName").hidden = false; urlWrap.appendChild($("fName")); }  // 名称は必ず出す
  entry.modes = normModes(entry.modes);
  fields.forEach(paintUrlMode);
  $("btnGenre").hidden = !(autoGenreTab(view) && fields.includes("urlRakuten"));
  $("btnGenreAmz").hidden = !(autoGenreTab(view) && fields.includes("urlAmazon"));

  /* 何の窓か一目で分かるよう、頭に色を当てる（v1.16.7）。狩り場は区分ごとの色 */
  const box = $("rankModalBox");
  box.classList.add("m-tone", "m-kariba");
  box.classList.remove("m-off", "m-def", "m-riv");
  const sideCls = SEC(view).side ? SIDE(SEC(view).side).cls.replace("sd-", "m-") : "";
  if (sideCls) box.classList.add(sideCls);
  $("rankModalTtl").innerHTML =
    `<span class="m-chip">狩り場</span>${esc(SEC(view).icon || "")} ` +
    `${esc(SEC(view).label)}を${isNew ? "追加" : "編集"}`;
  $("rNameLabel").textContent = SEC(view).nameLabel;
  $("rName").value    = entry.name;
  $("rName2").value   = entry.nameAmazon || "";

  /* 大カテゴリ。決まった選択肢のタブ（強さ）はドロップダウンにする */
  const cats = catList(view);
  $("rCatLabel").textContent = SEC(view).catLabel || "大カテゴリ";
  $("rCat").hidden    = cats.length > 0;
  $("rCatSel").hidden = !cats.length;
  if (cats.length) {
    const cur = isNew ? "" : (entry.category || "");
    $("rCatSel").innerHTML = cats.map((o) =>
      `<option value="${esc(o.v)}"${o.v === cur ? " selected" : ""}>${esc(o.label)}</option>`).join("");
    $("rCatSel").value = cats.some((o) => o.v === cur) ? cur : "";
    $("rCatSel").className = "side-sel side-sel-lg " + (cats.find((o) => o.v === $("rCatSel").value) || cats[0]).cls;
  } else {
    $("rCat").value = isNew ? "" : entry.category;
  }
  /* 使わない項目は出さない（ランキングのカテゴリー名・ライバルの確認内容） */
  const omit = SEC(view).omit || [];
  $("fNote").hidden = omit.includes("note");
  $("fCat").hidden  = omit.includes("cat");
  $("rUrl").value     = entry.url;
  $("rUrlAmz").value  = entry.urlAmazon || "";
  $("rUrlRak").value  = entry.urlRakuten || "";
  $("rImage").value   = entry.image;
  renderImgPrev();
  renderRankPicks();
  $("rNote").value    = entry.checkNote;
  $("rChecked").value = entry.checkedAt;
  $("btnDelRank").style.visibility = isNew ? "hidden" : "visible";

  $("rankModal").hidden = false;
  setTimeout(() => $("rName").focus(), 30);
}
function closeRank() { $("rankModal").hidden = true; entry = null; }

function renderImgPrev() {
  const url = $("rImage").value.trim();
  $("rImagePrev").innerHTML = url
    ? `<img class="img-big" src="${esc(url)}" alt="" referrerpolicy="no-referrer"
           onerror="this.onerror=null;this.parentNode.classList.add('broken');this.remove()">`
    : "";
  $("rImagePrev").classList.toggle("empty", !url);
  $("rImagePrev").classList.remove("broken");
}

/* モーダル下部：この行に追加済みの商品 */
function renderRankPicks() {
  const picks = (entry.picks || []).slice()
    .sort((a, b) => (b.addedAt || "").localeCompare(a.addedAt || ""));
  $("rPickCnt").textContent = picks.length ? `${picks.length} 件` : "";

  if (!picks.length) {
    $("rPickList").innerHTML = `<p class="pick-none">まだありません。一覧の「商品」列を開くと追加できます。</p>`;
    return;
  }
  const thumb = (src) => src
    ? `<img class="pick-thumb" src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer"
           onerror="this.onerror=null;this.classList.add('broken');this.src='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'">`
    : `<span class="pick-thumb none"></span>`;
  const link = (u) => u
    ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="${esc(u)}">${esc(prettyUrl(u, 44))}</a>`
    : '<span class="dash">—</span>';

  $("rPickList").innerHTML = `<div class="pick-tbl-wrap"><table class="pick-tbl pick-tbl-view">
    <colgroup><col style="width:104px"><col style="width:64px"><col style="width:64px"><col style="width:220px"><col><col></colgroup>
    <thead><tr>
      <th class="td-date">追加日</th><th class="td-img">amazon画像</th><th class="td-img">楽天画像</th>
      <th class="td-title">商品名</th><th class="td-url">amazonURL</th><th class="td-url">楽天URL</th>
    </tr></thead>
    <tbody>${picks.map((p) => `
      <tr>
        <td class="td-date">${esc(p.addedAt || "—")}</td>
        <td class="td-img">${thumb(p.imageAmazon)}</td>
        <td class="td-img">${thumb(p.imageRakuten)}</td>
        <td class="td-title${p.title ? "" : " none"}">${esc(p.title || "—")}</td>
        <td class="td-url">${link(p.urlAmazon)}</td>
        <td class="td-url">${link(p.urlRakuten)}</td>
      </tr>`).join("")}</tbody>
  </table></div>`;
}

function saveRank() {
  const fields = urlFieldsOf(view);
  const INPUT = { url: "rUrl", urlAmazon: "rUrlAmz", urlRakuten: "rUrlRak" };
  const name = $("rName").value.trim();
  const name2 = $("fName2").hidden ? "" : $("rName2").value.trim();
  const vals = Object.fromEntries(fields.map((f) => [f, $(INPUT[f]).value.trim()]));
  if (!name && !name2) { toast(`${SEC(view).nameLabel}は必須です`, true); $("rName").focus(); return; }
  if (!fields.some((f) => vals[f])) {
    toast(fields.length > 1 ? "URLをどちらか入れてください" : "URLは必須です", true);
    $(INPUT[fields[0]]).focus();
    return;
  }

  entry.name = name;
  entry.nameAmazon = $("fName2").hidden ? (entry.nameAmazon || "") : $("rName2").value.trim();
  /* 画面に出ていないURL欄は今の値のまま（タブを移してきた行の反対側を消さない） */
  for (const f of ["url", "urlAmazon", "urlRakuten"]) if (fields.includes(f)) entry[f] = weeklyFix(view, f, vals[f] || "");
  const cats = catList(view);
  if (!$("fCat").hidden) entry.category = cats.length ? $("rCatSel").value : ($("rCat").value.trim() || "未分類");
  entry.image     = $("rImage").value.trim();
  if (!$("fNote").hidden) entry.checkNote = $("rNote").value.trim();
  entry.checkedAt = $("rChecked").value || "";
  entry.updatedAt = nowIso();

  /* 区分タブなら、選んだ区分のタブへ入れる（違うタブを選んだら移動） */
  const target = SEC(view).side ? sideSecOf($("rSide").value) : view;
  const moved  = target !== view;
  if (moved && !isNew) removeById(view, entry.id);
  upsert(target, entry);
  if (isNew) pinned.set(entry.id, ++pinSeq);      // 新規はこのあと一番上に出す
  if (moved) { view = target; renderAll(); }
  closeRank();
  if (isNew) renderBody();
  if (isNew) setTimeout(() => {
    const row = $("list").querySelector("tr.r-main.is-new");
    if (row) row.scrollIntoView({ block: "center", behavior: "smooth" });
  }, 40);
  toast(moved ? `${SEC(target).label} に${isNew ? "追加" : "移動"}しました`
              : (isNew ? "追加しました" : "保存しました"));
}

function deleteRank() {
  if (!confirm(`「${entry.name}」を削除します。よろしいですか？`)) return;
  removeById(view, entry.id);
  closeRank();
  toast("削除しました");
}

/* 全タブの「チェックした商品」を1本のリストにする */
function allPicks() {
  const rows = [];
  for (const sec of SECTIONS) {
    for (const it of itemsOf(sec.key)) {
      for (const p of it.picks) rows.push({ sec: sec.key, item: it, p });
    }
  }
  return rows;
}
/* 買付の選択肢を3つに仕分ける（v1.4.1）。
   値を決め打ちにすると、項目管理で足した選択肢（例「買付予定-仕入れ確定」）が漏れるので、
   「先頭＝まだ手を付けていない」「赤系＝見送り」「緑系＝買い終わった」という性質で分ける。
     active … 買付予定タブ（進行中）
     done   … 買付済タブ（完了）
   先頭と赤系はどちらにも入らない。 */
function buySets() {
  const mid = [], green = [], dead = [];
  let seenGreen = false;
  stList("buy").forEach((o, i) => {
    if (i === 0) return;                           // 先頭（買付前）はどれにも入れない
    if (NG_COLORS.has(o.color)) return;            // 赤・ピンク（買付不可・スキップ）も外す
    if (DONE_COLORS.has(o.color)) { seenGreen = true; green.push(o); return; }
    /* v1.18.5: 緑より後ろに置かれた緑でない段階は「届いたあとに外したもの」。
       ここも値の決め打ちはせず、色と並び順だけで決める。足せばそのぶん破棄タブに入る。 */
    if (seenGreen) dead.push(o); else mid.push(o);
  });
  /* 進行中が2つ以上なら、いちばん最後（買付済の直前の段階）を独立したタブに出す（v1.5.0） */
  const last = mid.length > 1 ? mid[mid.length - 1] : null;
  /* 緑は「買付が終わったあと」の段階。並びの先頭が買付済、そのあとは到着分（v1.15.0）。
     ここも値の決め打ちはせず、色と並び順で決める。緑を足せば、そのぶん到着分に入る。 */
  const boughtOpt  = green[0] || null;
  const arrivedOps = green.slice(1);
  return {
    active: new Set(mid.filter((o) => o !== last).map((o) => o.v)),
    last:   new Set(last ? [last.v] : []),
    lastOpt: last,
    done:    new Set(boughtOpt ? [boughtOpt.v] : []),
    arrived: new Set(arrivedOps.map((o) => o.v)),
    arrivedOpt: arrivedOps[0] || null,
    dumped: new Set(dead.map((o) => o.v)),
    dumpedOpt: dead[0] || null,
  };
}
/* 「買付予定-仕入れ確定」タブの見出しは、その選択肢の名前をそのまま使う */
const secLabel = (sec) => {
  /* 選択肢の名前をそのまま見出しにするタブ（lastOpt / arrivedOpt / dumpedOpt）。
     無ければタブの既定の名前（v1.18.5 で引き方をまとめた） */
  const o = sec.buyOnly ? buySets()[`${sec.buyOnly}Opt`] : null;
  return o?.label || sec.label;
};
const buyActiveSet = () => buySets().active;       // 旧名（まだ使っているところ用）

/* そのタブに出す商品。買付予定 / 買付済 は買付の状態で絞る（v0.95.0 / v1.4.1） */
/* 買付のドロップダウンを選び直すと、その行は別のタブへ移る。
   でも選んだ瞬間に目の前から消えると何をしたのか分からないので、
   「保存」を押すまでは元のタブに留めておく（v1.6.0）。
   key は "商品ID|行ID"、値は { from: 元のタブ, to: 行き先のタブ }。 */
const heldMoves = new Map();

/* ステータスのドロップダウンを触ったら、下の「保存」を押してもらうまで
   自動保存（プッシュ）を止める（v1.6.4）。行き先が変わらない変更でも止める。 */
let holdSave = false;

/* この行が本来いるべき買付タブ */
function buySecOf(p) {
  const sets = buySets();
  const v = pickVal(p, "buy");
  for (const s of SECTIONS) {
    if (s.kind !== "added" || !s.buyOnly) continue;
    const ok = sets[s.buyOnly] || sets.active;   // done / last / arrived / dumped / active
    if (ok.has(v)) return s.key;
  }
  return SECTIONS.find((s) => s.kind === "added" && !s.buyOnly)?.key || "products";
}

function picksOfView(key = view) {
  const sec = SEC(key);
  /* 「対応前」はまだ色のついていない行だけ（v1.14.2）。
     赤・青・緑が付いたら、それぞれの行き先タブで見る。全部は「全体」タブに残る。 */
  if (sec?.toneOnly != null) return allPicks().filter((r) => pickTone(r.p) === sec.toneOnly);
  const mode = sec?.buyOnly;
  if (!mode) return allPicks();                    // 全体は全部（履歴として残す）
  if (!hasField("buy")) return [];                 // 買付の項目を消していたら出しようがない
  const sets = buySets();
  const ok = sets[mode] || sets.active;          // done / last / arrived / dumped / active
  return allPicks().filter((r) => {
    const held = heldMoves.get(`${r.item.id}|${r.p.id}`);
    if (held) return held.from === key;            // 保存するまでは元のタブに居座る
    return ok.has(pickVal(r.p, "buy"));
  });
}

/* ドロップダウンを選び直した直後に呼ぶ。行き先が変わるなら控えておく */
function noteMove(key, p, btn) {
  if (hasField("buy")) {
    const held = heldMoves.get(key);
    const from = held ? held.from : view;
    const to   = buySecOf(p);
    if (to === from || !SEC(from)?.buyOnly) heldMoves.delete(key);
    else heldMoves.set(key, { from, to });
  }
  const cell = btn?.parentElement;
  if (cell) {                                      // 行き先を小さく添える
    const held = heldMoves.get(key);
    let tag = cell.querySelector(".mv-to");
    if (held) {
      if (!tag) { tag = document.createElement("span"); tag.className = "mv-to"; cell.appendChild(tag); }
      tag.textContent = "→ " + (secLabel(SEC(held.to)) || "");
    } else if (tag) tag.remove();
    btn.closest("tr")?.classList.toggle("pk-moving", Boolean(held));
  }
  renderSaveBar();
}

/* 画面の下に出る保存の帯 */
function renderSaveBar() {
  const bar = $("saveBar"); if (!bar) return;
  const n = heldMoves.size;
  const show = dirty || n > 0 || holdSave || saving;
  bar.hidden = !show;
  if (!show) return;
  const btn = $("sbSave"), msg = $("sbMsg");
  if (saving) { msg.textContent = "保存しています…"; btn.disabled = true; btn.textContent = "⟳ 保存中"; return; }
  btn.disabled = false;
  if (n) {
    const names = [...new Set([...heldMoves.values()].map((h) => secLabel(SEC(h.to))).filter(Boolean))];
    msg.textContent = `${n}件の行き先が変わりました（保存すると「${names.join("」「")}」へ移ります）`;
    btn.textContent = `💾 保存して移動（${n}件）`;
  } else if (holdSave) {
    msg.textContent = saveErr ? saveErr : "ステータスを変えました（押すまで保存しません）";
    btn.textContent = "💾 保存";
  } else {
    msg.textContent = saveErr ? saveErr : "未保存の変更があります";
    btn.textContent = "💾 保存";
  }
}
const pickTotal = (key = view) => picksOfView(key).length;

/* "itemId|pickId" から、どのタブの何かを引き当てる（タブをまたいで使う） */
function locatePick(key) {
  const [itemId, pickId] = String(key).split("|");
  for (const sec of SECTIONS) {
    const it = itemsOf(sec.key).find((i) => i.id === itemId);
    const p  = it?.picks.find((x) => x.id === pickId);
    if (p) return { sec: sec.key, it, p };
  }
  return null;
}

/* 行を別のタブ（区分）へ移す。データ形式は共通なのでそのまま渡すだけ */
function moveItem(item, from, to) {
  data.sections[from].items = itemsOf(from).filter((x) => x.id !== item.id);
  item.updatedAt = nowIso();
  itemsOf(to).push(item);
  persistLocal(); markDirty(true);
  view = to;                       // 移した先のタブを開いて結果を見せる
  renderAll();
  toast(`「${item.name}」を ${SEC(to).label} に移しました`);
}

/* ---------- 共通の更新 ---------- */
function upsert(key, item) {
  const arr = itemsOf(key);
  const i = arr.findIndex((x) => x.id === item.id);
  if (i >= 0) arr[i] = item; else arr.unshift(item);     // 新規は先頭に積む
  persistLocal(); markDirty(true); renderAll();
}

function removeById(key, id) {
  data.sections[key].items = itemsOf(key).filter((x) => x.id !== id);
  persistLocal(); markDirty(true); renderAll();
}

/* =========================================================
   GitHub（Contents API）
   ========================================================= */
/* バイト列を文字に直してから btoa に渡す。
   String.fromCharCode(...bytes) と一度に展開すると、引数が多すぎて
   「Maximum call stack size exceeded」で落ちる。データが100KBほどで起きていた（v1.12.1で修正）。
   32KBずつ小分けにして渡せば、いくら大きくなっても落ちない。 */
const B64_CHUNK = 0x8000;
function b64encode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i += B64_CHUNK) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + B64_CHUNK));
  }
  return btoa(bin);
}
/* いまのデータの大きさ（KB）。ログと保存の記録に出す */
const dataKB = () => Math.round(new TextEncoder().encode(JSON.stringify(data)).length / 1024);
/* data: で始まる画像（ファイルから入れたもの）だけ数える。URLで持っているものは軽い */
function embeddedImgs() {
  const out = [];
  for (const r of allPicks()) {
    for (const k of ["refImage", "imageAmazon", "imageRakuten"]) {
      const v = r.p[k] || "";
      if (v.startsWith("data:")) out.push(v.length);
    }
    for (const o of (r.p.suppliers || [])) if ((o.img || "").startsWith("data:")) out.push(o.img.length);
  }
  return out;
}
const imgCount = () => embeddedImgs().length;
const imgKB    = () => Math.round(embeddedImgs().reduce((t, n) => t + n, 0) / 1024);
const b64decode = (b64) =>
  new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));

function ghHeaders() {
  const h = { Accept: "application/vnd.github+json" };
  if (cfg.pat) h.Authorization = `token ${cfg.pat}`;
  return h;
}
const ghBase   = () => `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${DATA_PATH}`;
const ghGetUrl = () => `${ghBase()}?ref=${encodeURIComponent(cfg.branch)}`;
const cfgReady = () => Boolean(cfg.owner && cfg.repo && cfg.branch);

async function pullFromGitHub(silent) {
  if (!cfgReady()) { if (!silent) toast("オーナー/リポジトリを入力してください", true); return false; }
  try {
    const res = await fetch(ghGetUrl(), { headers: ghHeaders(), cache: "no-store" });
    if (res.status === 404) {
      if (!silent) toast(`404: ${cfg.owner}/${cfg.repo} @ ${cfg.branch} に ${DATA_PATH} が見つかりません（リポジトリ名・ブランチ、またはトークンの対象リポジトリを確認）`, true);
      return false;
    }
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);

    const json = await res.json();
    sha = json.sha;
    data = normalize(JSON.parse(b64decode(json.content)));
    remoteCount = totalCount();
    persistLocal(false); markDirty(false); renderAll();
    if (!silent) toast("GitHubから読み込みました");
    return true;
  } catch (e) {
    if (!silent) toast("読み込み失敗: " + e.message, true);
    return false;
  }
}

async function saveToGitHub(auto = false) {
  if (!cfgReady()) {
    if (auto) return;
    toast("設定でオーナー/リポジトリを入力してください", true); openCfg(); return;
  }
  if (!cfg.pat) {
    if (auto) return;
    toast("設定でPersonal Access Tokenを入力してください", true); openCfg(); return;
  }
  if (booting) return;                               // 起動時の突き合わせが終わるまでは保存しない
  if (saving) { saveAgain = true; return; }          // 保存中の変更は終わってからもう一度
  if (auto && !dirty) return;

  /* GitHub側より減っていたら、勝手に上書きしない。
     v1.15.2まで「半分より下」でしか止めず、41件→31件のような減り方を素通りさせていた。
     1割か3件、どちらか大きいほうを超えて減ったら止める（v1.15.3）。
     実際に起きた 65件→54件（11件・17%）も、これなら止まる。 */
  const now = totalCount();
  const drop = remoteCount === null ? 0 : remoteCount - now;
  const limit = remoteCount === null ? 0 : Math.max(3, Math.round(remoteCount * 0.1));
  if (remoteCount !== null && remoteCount >= 5 && drop > limit) {
    if (auto) {
      saveErr = `件数が ${remoteCount} → ${now} に減っています。自動保存は止めました`;
      renderSaveState();
      toast(saveErr + "（意図した削除なら「💾 保存」を押してください）", true);
      return;
    }
    if (!confirm(`GitHub上は ${remoteCount} 件でしたが、いまは ${now} 件です。\nこの内容で上書きしますか？`)) return;
  }

  clearTimeout(autoTimer); autoTimer = null;
  saving = true; renderSaveState();
  const btn = $("btnSaveGh");
  btn.disabled = true; btn.textContent = "保存中…"; btn.classList.remove("is-idle");

  const put = async () => {
    data.updatedAt = nowIso();
    const n = SECTIONS.reduce((t, s) => t + itemsOf(s.key).length, 0);
    const body = {
      message: `Update ${DATA_PATH} (${n} items)`,
      content: b64encode(JSON.stringify(data, null, 2)),
      branch:  cfg.branch,
    };
    if (sha) body.sha = sha;
    const res = await fetch(ghBase(), {
      method: "PUT",
      headers: { ...ghHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return { res, out: await res.json() };
  };

  try {
    const head = await fetch(ghGetUrl(), { headers: ghHeaders(), cache: "no-store" });
    if (head.ok) sha = (await head.json()).sha;
    else if (head.status === 404) sha = null;
    else throw new Error(`${head.status} ${head.statusText}`);

    let { res, out } = await put();
    if (res.status === 409) {                        // 別端末が先に保存した → shaを取り直して一度だけ再試行
      const again = await fetch(ghGetUrl(), { headers: ghHeaders(), cache: "no-store" });
      sha = again.ok ? (await again.json()).sha : null;
      ({ res, out } = await put());
    }
    if (!res.ok) throw new Error(`${res.status} ${out.message || res.statusText}`);

    sha = out.content.sha;
    remoteCount = totalCount();
    saveErr = ""; saveFails = 0;
    savedAt = new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
    dirty = false; dirtySince = 0;
    logLine("保存", `GitHubに保存（${auto ? "自動" : "手動"}）商品=${allPicks().length}件 ${dataKB()}KB`);
    if (!auto) toast("GitHubに保存しました");
    holdSave = false;                                          // 自動保存を再開（v1.6.4）
    if (heldMoves.size) { heldMoves.clear(); renderAll(); }   // ここで行がタブを移る（v1.6.0）
  } catch (e) {
    saveErr = e.message;
    saveFails++;
    logLine("保存失敗", `${auto ? "自動" : "手動"} ${e.message}（${saveFails}回目）`);
    if (!auto || saveFails === 1) toast((auto ? "自動保存に失敗: " : "保存失敗: ") + e.message, true);
    if (cfg.autoSave && saveFails <= RETRY_MAX) {          // 一時的な不調なら少し待って再試行
      clearTimeout(autoTimer);
      autoTimer = setTimeout(() => saveToGitHub(true), RETRY_WAIT);
    }
  } finally {
    saving = false;
    btn.disabled = false; btn.textContent = "💾 保存";
    renderSaveState();
    if (saveAgain) { saveAgain = false; markDirty(true); }
    else if (dirty && cfg.autoSave && !saveErr) scheduleAutoSave();
  }
}

/* 画面を離れる/裏に回すときに取りこぼさない */
function flushSave() {
  if (!booting && dirty && cfg.autoSave && canSave() && !saving) saveToGitHub(true);
}

/* =========================================================
   ドロップダウンのラベル編集
   ========================================================= */
function renderLabelEditor(boxId = "labEditor", only = "") {
  const L = ensureLabels;
  const box = $(boxId);

  box.innerHTML = ALL_ST_FIELDS().filter((f) => !only || f.key === only).map((f) => {
    const list = stList(f.key);
    /* 仕入れ先の状態は作り付けの項目なので、消せない（消すと行が壊れる） */
    const fixed = f.key === SUP_ST_KEY;
    return `<div class="lab-grp" data-grp="${esc(f.key)}">
      <p class="cfg-sec-ttl">${esc(stTitle(f.key))}${only && !fixed ? `
        <span class="grow"></span>
        <button type="button" class="btn btn-ghost btn-xs btn-danger" data-fdel="${esc(f.key)}">この項目を削除</button>` : ""}</p>
      ${fixed ? `<p class="lab-note">仕入れ先の行（🥊形状画像・仕入れ先の窓）に出る状態です。
        表の列にはなりません。文言・色・並び順・増減はここで変えられます。</p>` : ""}
      ${list.map((o, i) => `
        <div class="lab-row" data-lab="${esc(f.key)}|${esc(o.v)}">
          <span class="lab-move">
            <button type="button" class="ord-btn" data-mv="up"${i === 0 ? " disabled" : ""} title="1つ上へ">↑</button>
            <button type="button" class="ord-btn" data-mv="down"${i === list.length - 1 ? " disabled" : ""} title="1つ下へ">↓</button>
          </span>
          <span class="lab-sw">${SWATCHES.map((sw) =>
            `<button type="button" class="sw-${sw.c}${sw.c === o.color ? " on" : ""}"
                     data-color="${sw.c}" title="${esc(sw.label)}"></button>`).join("")}</span>
          <input class="lab-in" type="text" maxlength="24" value="${esc(o.label)}" placeholder="表示名">
          <span class="lab-prev sw-${o.color}">${esc(o.label)}</span>
          <button type="button" class="icon-btn lab-del" data-del title="この選択肢を削除"${list.length < 2 ? " disabled" : ""}>✕</button>
        </div>`).join("")}
      <button type="button" class="btn btn-ghost btn-xs lab-add" data-add>＋ 選択肢を追加</button>
    </div>`;
  }).join("");

  const commit = (redraw) => {
    persistLocal(); markDirty(true); renderBody();
    if (redraw) renderLabelEditor(boxId, only);
  };

  box.querySelectorAll(".lab-row").forEach((row) => {
    const [key, v] = row.dataset.lab.split("|");
    const at = () => { const arr = L()[key]; return { arr, i: arr.findIndex((x) => x.v === v) }; };

    row.querySelector(".lab-in").oninput = (e) => {
      const { arr, i } = at();
      if (i < 0) return;
      const o = arr[i];
      o.label = e.target.value.slice(0, 24) || "(未設定)";
      const prev = row.querySelector(".lab-prev");
      prev.textContent = o.label;
      commit(false);
    };
    row.querySelectorAll(".lab-sw button").forEach((b) => {
      b.onclick = () => {
        const { arr, i } = at();
        if (i < 0) return;
        const o = arr[i];
        o.color = b.dataset.color;
        row.querySelector(".lab-prev").className = "lab-prev sw-" + o.color;
        row.querySelectorAll(".lab-sw button").forEach((x) =>
          x.classList.toggle("on", x.dataset.color === o.color));
        commit(false);
      };
    });
    row.querySelectorAll("[data-mv]").forEach((b) => {
      b.onclick = () => {
        const { arr, i } = at();
        const j = i + (b.dataset.mv === "up" ? -1 : 1);
        if (i < 0 || j < 0 || j >= arr.length) return;
        [arr[i], arr[j]] = [arr[j], arr[i]];
        commit(true);
      };
    });
    row.querySelector("[data-del]").onclick = () => {
      const { arr, i } = at();
      if (i < 0) return;
      if (arr.length < 2) { toast("選択肢は1つ以上必要です", true); return; }
      const used = allPicks().filter((r) => pickVal(r.p, key) === v).length;
      const name = arr[i].label;
      const moveTo = (arr[0].v === v ? arr[1] : arr[0]).label;
      if (!confirm(used
        ? `「${name}」を削除します。この選択肢が付いた商品 ${used} 件は「${moveTo}」に変わります。よろしいですか？`
        : `「${name}」を削除します。よろしいですか？`)) return;
      arr.splice(i, 1);
      reconcileLabels(data);
      commit(true);
      toast(used ? `削除しました（商品 ${used} 件を付け替え）` : "削除しました");
    };
  });

  box.querySelectorAll("[data-fdel]").forEach((b) => {
    b.onclick = () => {
      const key = b.dataset.fdel;
      const name = stTitle(key);
      const used = allPicks().filter((r) => {
        const v = pickVal(r.p, key);
        return v && v !== (stList(key)[0]?.v ?? "");
      }).length;
      if (!confirm(`項目「${name}」を消します。表からこの列が無くなります` +
        (used ? `（${used} 件に付いている値は残りますが見えなくなります）` : "") + "。よろしいですか？")) return;
      data.fields = stFields().filter((f) => f.key !== key);
      delete data.labels[key];
      persistLocal(); markDirty(true);
      colTab = "lab_" + (stFields()[0]?.key || "");
      if (!stFields().length) colTab = "amazon";
      colLabShown = "";
      renderBody(); renderColModal();
      toast(`「${name}」を消しました`);
    };
  });

  box.querySelectorAll("[data-add]").forEach((b) => {
    b.onclick = () => {
      const key = b.closest(".lab-grp").dataset.grp;
      L()[key].push({ v: newOptVal(), label: "新しい選択肢", color: "gray" });
      commit(true);
      const rows = box.querySelectorAll(`.lab-grp[data-grp="${key}"] .lab-row .lab-in`);
      const last = rows[rows.length - 1];
      if (last) { last.focus(); last.select(); }
    };
  });
}

/* =========================================================
   履歴から復元（コミット履歴を全部読んで統合する）
   ========================================================= */
const ghCommitsUrl = (n) =>
  `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/commits` +
  `?path=${encodeURIComponent(DATA_PATH)}&sha=${encodeURIComponent(cfg.branch)}&per_page=${n}`;
const ghFileAtUrl = (sha) => `${ghBase()}?ref=${encodeURIComponent(sha)}`;

/* 壊れた画像URLを直す。連結してしまったものは最初の1本を取り、ロゴ類は捨てる */
function cleanImage(v) {
  const all = String(v || "").match(/https?:\/\/[^\s"']+?\.(?:jpg|jpeg|png|webp|gif)(?:\?[^\s"']*)?/gi) || [];
  for (const u of all) if (!isJunkImage(u)) return u;
  return "";
}

/* 古い版から新しい版へ重ねて、消えたものを拾い直す */
function mergeVersions(versions) {
  const items = new Map();                    // itemId → { sec, item }
  const picksOf = new Map();                  // itemId → Map(URL or id → pick)

  for (const v of versions) {                 // versions は古い順
    for (const sec of SECTIONS) {
      for (const it of v.sections[sec.key].items) {
        const bag = picksOf.get(it.id) || new Map();
        for (const p of it.picks) {
          const key = p.urlAmazon || p.urlRakuten || p.id;
          const old = bag.get(key);
          const fix = (q) => ({
            ...q,
            imageAmazon:  cleanImage(q.imageAmazon),
            imageRakuten: cleanImage(q.imageRakuten),
          });
          const cur = fix(p);
          bag.set(key, old
            ? { ...old, ...cur,
                urlAmazon:    cur.urlAmazon    || old.urlAmazon,
                urlRakuten:   cur.urlRakuten   || old.urlRakuten,
                imageAmazon:  cur.imageAmazon  || old.imageAmazon,
                imageRakuten: cur.imageRakuten || old.imageRakuten,
                sales30: cur.sales30 || old.sales30,
                rival:   cur.rival   || old.rival,
                quality: cur.quality || old.quality,
                title:   cur.title   || old.title,
                addedAt: old.addedAt || cur.addedAt }   // 追加日は最初に見た日を残す
            : cur);
        }
        picksOf.set(it.id, bag);
        const prev = items.get(it.id);
        items.set(it.id, { sec: sec.key, item: { ...(prev?.item || {}), ...it, image: cleanImage(it.image) || (prev?.item.image || "") } });
      }
    }
  }

  /* 並びは最新版のものを尊重し、最新版に無いものは後ろに付ける */
  const newest = versions.at(-1);
  const order = new Map();
  let n = 0;
  for (const sec of SECTIONS) for (const it of newest.sections[sec.key].items) order.set(it.id, n++);

  const out = emptyData();
  const list = [...items.values()].sort((a, b) =>
    (order.has(a.item.id) ? order.get(a.item.id) : 1e9) - (order.has(b.item.id) ? order.get(b.item.id) : 1e9));
  for (const { sec, item } of list) {
    const picks = [...(picksOf.get(item.id) || new Map()).values()]
      .filter((p) => p.urlAmazon || p.urlRakuten)
      .sort((a, b) => (b.addedAt || "").localeCompare(a.addedAt || ""));
    out.sections[sec].items.push({ ...item, picks });
  }
  out.labels = normLabels(newest.labels);
  out.updatedAt = nowIso();
  return out;
}

async function restoreFromHistory() {
  if (!cfgReady() || !cfg.pat) { toast("先にオーナー／リポジトリ／トークンを入れてください", true); return; }
  const n = Math.min(100, Math.max(1, parseInt($("cHistN").value, 10) || 30));
  const btn = $("btnRestore"), out = $("restoreOut");
  btn.disabled = true; btn.textContent = "読み込み中…";
  out.hidden = false;
  out.innerHTML = `<p class="hint">コミット一覧を取得しています…</p>`;

  try {
    const res = await fetch(ghCommitsUrl(n), { headers: ghHeaders(), cache: "no-store" });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    const commits = await res.json();
    if (!commits.length) throw new Error("履歴が見つかりません");

    const rows = [];
    const versions = [];
    for (let i = commits.length - 1; i >= 0; i--) {          // 古い順に読む
      const c = commits[i];
      out.innerHTML = `<p class="hint">${commits.length - i} / ${commits.length} 版を読み込み中…</p>`;
      const r = await fetch(ghFileAtUrl(c.sha), { headers: ghHeaders(), cache: "no-store" });
      if (!r.ok) continue;
      let v;
      try { v = normalize(JSON.parse(b64decode((await r.json()).content))); } catch { continue; }
      versions.push(v);
      const it = SECTIONS.reduce((t, s) => t + v.sections[s.key].items.length, 0);
      const pk = SECTIONS.reduce((t, s) => t + v.sections[s.key].items.reduce((m, x) => m + x.picks.length, 0), 0);
      rows.unshift({ sha: c.sha.slice(0, 7), at: (c.commit?.author?.date || "").replace("T", " ").slice(0, 16), it, pk });
    }
    if (!versions.length) throw new Error("読める版がありませんでした");

    const merged = mergeVersions(versions);
    const mi = SECTIONS.reduce((t, s) => t + merged.sections[s.key].items.length, 0);
    const mp = SECTIONS.reduce((t, s) => t + merged.sections[s.key].items.reduce((m, x) => m + x.picks.length, 0), 0);
    const cur = [SECTIONS.reduce((t, s) => t + itemsOf(s.key).length, 0), pickTotal()];

    out.innerHTML = `
      <p class="restore-sum"><b>${versions.length} 版</b>を統合しました →
        ランキング行 <b>${mi}</b>（いま ${cur[0]}） / 商品 <b>${mp}</b>（いま ${cur[1]}）</p>
      <div class="restore-list"><table class="restore-tbl">
        <thead><tr><th>コミット</th><th>日時</th><th>行</th><th>商品</th></tr></thead>
        <tbody>${rows.map((r) => `<tr><td class="mono">${esc(r.sha)}</td><td class="mono">${esc(r.at)}</td><td>${r.it}</td><td>${r.pk}</td></tr>`).join("")}</tbody>
      </table></div>
      <button class="btn btn-primary btn-sm" id="btnApplyRestore">この内容を画面に反映する</button>
      <p class="hint">反映しても、この時点ではGitHubに書き込みません。中身を確かめてから「💾 保存」を押してください。</p>`;

    $("btnApplyRestore").onclick = () => {
      data = merged;
      persistLocal(); markDirty(true); renderAll();
      $("cfgModal").hidden = true;
      toast(`復元しました（行 ${mi} / 商品 ${mp}）。確認して「💾 保存」を押してください`);
    };
  } catch (e) {
    out.innerHTML = `<p class="hint err-text">読み込めませんでした: ${esc(e.message)}</p>`;
  } finally {
    btn.disabled = false; btn.textContent = "履歴を読み込んで統合";
  }
}

/* =========================================================
   設定
   ========================================================= */
function showCfgPane(id) {
  if (id === "pLabel") renderLabelEditor();
  $("cfgTabs").querySelectorAll(".cfg-tab").forEach((t) =>
    t.classList.toggle("on", t.dataset.pane === id));
  document.querySelectorAll(".cfg-pane").forEach((p) => { p.hidden = p.id !== id; });
  if (id === "pStore") renderStorePane();          // 開くたびに数え直す（v1.16.6）
}

function openCfg() {
  showCfgPane("pSave");
  $("cOwner").value  = cfg.owner;
  $("cRepo").value   = cfg.repo;
  $("cBranch").value = cfg.branch;
  $("cPat").value    = cfg.pat;
  $("cRkAppId").value = cfg.rakutenAppId || "";
  $("cRkKey").value   = cfg.rakutenAccessKey || "";
  document.querySelectorAll("[data-pw]").forEach((b) => {   // 開くたびに伏せ字へ戻す
    $(b.dataset.pw).type = "password";
    b.textContent = "表示"; b.title = b.ariaLabel = "表示する";
    b.classList.remove("on");
  });
  $("cProxy").value   = cfg.imgProxy || "";
  $("cAmzTag").value  = cfg.amazonTag || "";
  $("cRakuItem").value   = cfg.rakuItem   || RAKU_ITEM_DEF;
  $("cRakuSearch").value = cfg.rakuSearch || RAKU_SEARCH_DEF;
  $("cRakuOrder").value  = cfg.rakuOrder  || RAKU_ORDER_DEF;
  rakuTry();
  $("cProxy").placeholder = DEFAULT_PROXIES[0];
  $("cAutoSave").checked = cfg.autoSave !== false;
  $("cfgStatus").textContent = "";
  renderCfgUrl();
  $("cfgModal").hidden = false;
}
/* 画像取得テスト：どの段階で止まっているかを画面に出す */
async function runImgTest() {
  const url = $("cImgTest").value.trim();
  if (!url) { toast("商品URLを入れてください", true); $("cImgTest").focus(); return; }
  readCfgForm();                                   // 入力中の設定をそのまま使う

  const box = $("imgTest"), logEl = $("imgTestLog"), prev = $("imgTestPrev");
  box.hidden = false; logEl.innerHTML = ""; prev.innerHTML = "";
  const add = (stage, msg, cls) => {
    logEl.insertAdjacentHTML("beforeend",
      `<li class="${cls || ""}"><b>${esc(stage)}</b><span>${esc(msg)}</span></li>`);
  };
  add("開始", url);

  const btn = $("btnImgTest");
  btn.disabled = true; btn.textContent = "実行中…";
  const found = await guessImage(url, (stage, msg) => add(stage, msg));
  /* 楽天のURLなら、ジャンル名（パンくず）も一緒に試す */
  if (isRakutenUrl(url) || isAmazonUrl(url)) {
    const g = await fetchGenre(url, (stage, msg) => add(stage, msg));
    add("ジャンル名", g || "取得できず", g ? "ok" : "ng");
  }
  btn.disabled = false; btn.textContent = "実行";

  if (found) {
    add("画像URL", found, "ok");
    prev.innerHTML = `<img src="${esc(found)}" alt="" referrerpolicy="no-referrer">`;
  } else {
    add("画像URL", "取得できず", "ng");
  }
}

/* 全角英数・記号を半角に。空白と不可視文字も落とす */
function normId(s) {
  const punct = { "－": "-", "ー": "-", "―": "-", "‐": "-", "−": "-", "＿": "_", "．": ".", "／": "/", "：": ":" };
  return String(s ?? "")
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[－ー―‐−＿．／：]/g, (c) => punct[c])
    .replace(/[\s​-‍﻿]/g, "");
}

/* "https://github.com/owner/repo" や "owner/repo" の貼り付けも受け付ける */
function parseRepoInput(ownerRaw, repoRaw) {
  let o = normId(ownerRaw), r = normId(repoRaw);
  const fromUrl = (s) => {
    const m = s.match(/github\.com\/([^/]+)\/([^/?#]+)/i);
    return m ? [m[1], m[2]] : null;
  };
  const u = fromUrl(o) || fromUrl(r);
  if (u) { [o, r] = u; }
  else if (o.includes("/")) {
    const p = o.split("/").filter(Boolean);
    o = p[0];
    if (p[1]) r = p[1];
  }
  o = o.replace(/^\/+|\/+$/g, "");
  r = r.replace(/^\/+|\/+$/g, "").replace(/\.git$/i, "");
  return [o, r];
}

function readCfgForm() {
  const [owner, repo] = parseRepoInput($("cOwner").value, $("cRepo").value);
  cfg = {
    owner, repo,
    branch: normId($("cBranch").value) || "main",
    pat: $("cPat").value.trim(),
    rakutenAppId:     $("cRkAppId").value.trim(),
    rakutenAccessKey: $("cRkKey").value.trim(),
    imgProxy:         $("cProxy").value.trim(),
    amazonTag:        $("cAmzTag").value.trim(),
    /* 既定と同じなら持たない。あとで既定を直したときに、そちらが効くように */
    rakuItem:         ($("cRakuItem").value.trim()   === RAKU_ITEM_DEF   ? "" : $("cRakuItem").value.trim()),
    rakuSearch:       ($("cRakuSearch").value.trim() === RAKU_SEARCH_DEF ? "" : $("cRakuSearch").value.trim()),
    rakuOrder:        ($("cRakuOrder").value.trim()  === RAKU_ORDER_DEF  ? "" : $("cRakuOrder").value.trim()),
    autoSave:         $("cAutoSave").checked,
  };

  // 正規化した結果を画面にも反映して、何が送られるか見えるようにする
  $("cOwner").value  = cfg.owner;
  $("cRepo").value   = cfg.repo;
  $("cBranch").value = cfg.branch;

  saveCfg(); renderHeadBits(); renderCfgUrl();
}

/* どこで失敗しているのかを段階的に切り分ける */
async function testConnection() {
  readCfgForm();
  const el = $("cfgStatus");
  const set = (t) => { el.textContent = t; };
  if (!cfgReady()) { set("オーナー/リポジトリを入力してください"); return; }

  const bare = { Accept: "application/vnd.github+json" };
  const ok = [];
  set("テスト中…");
  try {
    // 1) リポジトリの存在（トークンなし）
    let r = await fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}`, { headers: bare, cache: "no-store" });
    if (r.status === 404) { set(`✕ リポジトリが見つかりません：${cfg.owner}/${cfg.repo}`); return; }
    if (!r.ok) { set(`✕ リポジトリ確認に失敗：${r.status}`); return; }
    const info = await r.json();
    ok.push(`✓ リポジトリ（既定ブランチ ${info.default_branch}）`);

    // 2) ファイルの存在（トークンなし）
    r = await fetch(ghGetUrl(), { headers: bare, cache: "no-store" });
    if (r.status === 404) { set(`${ok.join(" / ")} / ✕ ${cfg.branch} に ${DATA_PATH} がありません`); return; }
    if (!r.ok) { set(`${ok.join(" / ")} / ✕ ファイル確認に失敗：${r.status}`); return; }
    ok.push("✓ ファイル");

    // 3) トークンでの読み取り
    if (!cfg.pat) { set(`${ok.join(" / ")} / △ トークン未入力（読み込みのみ可）`); return; }
    r = await fetch(ghGetUrl(), { headers: ghHeaders(), cache: "no-store" });
    if (r.status === 401) { set(`${ok.join(" / ")} / ✕ トークンが無効です（貼り直してください）`); return; }
    if (r.status === 404) { set(`${ok.join(" / ")} / ✕ トークンがこのリポジトリを見られません（Repository access を確認）`); return; }
    if (!r.ok) { set(`${ok.join(" / ")} / ✕ トークンでの取得に失敗：${r.status}`); return; }
    ok.push("✓ トークン");

    // 4) 書き込み権限
    r = await fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}`, { headers: ghHeaders(), cache: "no-store" });
    const perm = r.ok ? (await r.json()).permissions : null;
    ok.push(perm?.push ? "✓ 書き込み権限" : "✕ 書き込み権限なし（Contents を Read and write に）");
    set(ok.join(" / "));
  } catch (e) {
    set("✕ 通信エラー：" + e.message);
  }
}

function renderCfgUrl() {
  const el = $("cfgUrl");
  if (!el) return;
  if (!cfgReady()) { el.textContent = ""; el.removeAttribute("href"); return; }
  el.href = ghGetUrl();
  el.textContent = ghGetUrl();
}

/* =========================================================
   起動
   ========================================================= */
function bind() {
  $("btnNew").onclick      = () => openRank(null);
  $("btnEditMode").onclick = () => {
    tableEdit = !tableEdit;
    $("btnEditMode").classList.toggle("on", tableEdit);
    $("btnEditMode").textContent = tableEdit ? "✓ 編集を終える" : "✎ 表編集";
    renderBody();
  };
  $("btnSettings").onclick = openCfg;
  $("btnNewWin").onclick = () => {
    const w = window.open(location.href, "_blank",
      `noopener,width=${Math.min(1600, screen.availWidth - 60)},height=${Math.min(1000, screen.availHeight - 60)}`);
    if (!w) toast("ポップアップがブロックされました。ブラウザで許可してください", true);
  };

  /* 同じブラウザの別ウィンドウで変更されたら、こちらにも取り込む */
  window.addEventListener("storage", (e) => {
    if (e.key !== LS_DATA || !e.newValue) return;
    const busy = !$("rankModal").hidden || !$("cfgModal").hidden || editPicks.size || addRows.size;
    if (busy) return;                       // 編集中は邪魔しない
    try {
      const next = normalize(JSON.parse(e.newValue));
      if ((next.updatedAt || "") <= (data.updatedAt || "")) return;
      data = next;
      renderAll();
      toast("別のウィンドウの変更を取り込みました");
    } catch { /* noop */ }
  });
  $("btnCols").onclick     = () => openColModal(!colModalOpen());
  $("colClose").onclick    = () => openColModal(false);
  /* 仕入れ先URLを複数入れるモーダル（v0.98.0） */
  $("supClose").onclick  = () => { if (supDraft) cancelDraft(); else closeSupModal(); };
  $("supOk").onclick     = () => { if (supDraft) cancelDraft(); else applySupModal(); };
  /* 2つの面の行き来（v1.16.0）。面を離れる前に、打ちかけのぶんを書いておく */
  $("supTabs").querySelectorAll("[data-suptab]").forEach((b) => {
    b.onclick = () => {
      if (b.disabled || b.dataset.suptab === supPane) return;
      closeStMenu();
      commitSupAll();
      supCommit(true);
      setSupPane(b.dataset.suptab);
    };
  });
  $("supDel").onclick    = () => {
    const key = supKey;
    if (!key) return;
    if (!delPick(key)) return;          // 「いいえ」なら開いたまま
    supTarget = null; supDirty = false; supKey = null;
    $("supModal").hidden = true;
  };
  /* 閉じたあと、そのままGitHubへ上げる（v1.12.2）。
     ステータスを触ったあとで自動保存を止めているときでも、ここから上げられる。 */
  $("supSaveOk").onclick = async () => {
    const b = $("supSaveOk");
    b.disabled = true;
    try {
      /* 作りかけなら、まず足す。足せなければ窓は開いたまま（v1.16.2） */
      if (supDraft) {
        commitSupAll(); supCommit(true);
        if (!commitDraft()) return;
      }
      applySupModal();                       // 打ちかけを書いてから閉じる
      if (canSave()) await saveToGitHub(false);
      else toast("この端末に保存しました（GitHubへは⚙️設定の登録が要ります）");
    } finally {
      b.disabled = false;
    }
  };

  /* ログ（v1.1.0） */
  $("btnWidth").onclick = () => {
    widthMode = !widthMode;
    $("btnWidth").classList.toggle("on", widthMode);
    renderBody();
    if (widthMode) toast("表の下で幅・揃え・ロックを調整できます");
  };
  /* 「＋ 商品追加」（v1.16.0 / v1.16.2で窓から足す形に）。
     行を先に足さず、基本情報の窓を開いて、そこで打ってもらう。 */
  $("btnPickNew").onclick = () => {
    if (!$("supModal").hidden) return;                  // もう開いている
    if (view !== DIRECT_TAB) { view = DIRECT_TAB; renderAll(); }
    openNewPickModal();
  };
  $("btnLog").onclick   = openLog;
  /* ログの左の「🗄 容量」。押すと⚙️設定の端末の控えが開く（v1.16.7） */
  $("btnStore").onclick = () => { openCfg(); showCfgPane("pStore"); };
  $("memoDone").onclick = closeMemo;
  /* ラクマートの飛び先を、設定画面でその場で確かめられるようにする（v1.7.0） */
  ["cRakuItem", "cRakuSearch", "cRakuOrder", "cRakuTry"].forEach((k) => { $(k).oninput = rakuTry; });
  $("cRakuReset").onclick = () => {
    $("cRakuItem").value   = RAKU_ITEM_DEF;
    $("cRakuSearch").value = RAKU_SEARCH_DEF;
    $("cRakuOrder").value  = RAKU_ORDER_DEF;
    rakuTry();
  };
  $("sbSave").onclick   = async () => {
    if (canSave()) {
      await saveToGitHub(false);
      if (saveErr) { renderSaveBar(); return; }               // 失敗したら動かさない
    } else {
      /* 保存先が未設定でも、この端末の中では動かしてあげる */
      holdSave = false;
      if (heldMoves.size) { heldMoves.clear(); renderAll(); }
      toast("この端末に保存しました（GitHubへは⚙️設定の登録が要ります）");
    }
    renderSaveBar();
  };
  $("logClose").onclick = () => { $("logModal").hidden = true; };
  $("logModal").onmousedown = (e) => { if (e.target === $("logModal")) $("logModal").hidden = true; };
  $("logClear").onclick = () => { LOG.length = 0; logLine("操作", "記録を消しました"); $("logBody").textContent = logText(); };
  $("logCopy").onclick  = async () => {
    try { await navigator.clipboard.writeText(logText()); toast("ログをコピーしました"); }
    catch { 
      const r = document.createRange(); r.selectNodeContents($("logBody"));
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
      toast("選択しました。Ctrl+C でコピーしてください");
    }
  };
  window.addEventListener("error", (e) =>
    logLine("例外", `${e.message} @ ${String(e.filename).split("/").pop()}:${e.lineno}`));
  window.addEventListener("unhandledrejection", (e) =>
    logLine("例外", "未処理の失敗: " + (e.reason?.message || e.reason)));
  logLine("起動", `v${VERSION} を開きました`);
  /* 作りかけのときは、打ちかけを捨てる前に一度きく（v1.16.2） */
  const leaveSup = () => { if (supDraft) cancelDraft(); else closeSupModal(); };
  $("supModal").onmousedown = (e) => { if (e.target === $("supModal")) leaveSup(); };
  $("supModal").onkeydown = (e) => { if (e.key === "Escape") { e.stopPropagation(); leaveSup(); } };

  /* 形状参考：ドロップ・貼り付け・URL・ファイル選択（v1.0.0） */
  const refBox = $("supRefBox");
  ["dragenter", "dragover"].forEach((ev) => refBox.addEventListener(ev, (e) => {
    e.preventDefault(); refBox.classList.add("drop");
  }));
  ["dragleave", "drop"].forEach((ev) => refBox.addEventListener(ev, (e) => {
    e.preventDefault(); refBox.classList.remove("drop");
  }));
  refBox.addEventListener("drop", (e) => {
    const f = e.dataTransfer?.files?.[0];
    if (f) return takeSupRefFile(f);
    const u = (e.dataTransfer?.getData("text/uri-list") || e.dataTransfer?.getData("text") || "").trim();
    if (u) takeRefUrl(u).then((v) => {
      supRef = v; supDirty = true; $("supRefUrl").value = v; paintSupRef(); supCommit(true);
    });
  });
  $("supModal").addEventListener("paste", (e) => {
    if (/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) &&
        document.activeElement !== refBox) {
      const t = (e.clipboardData?.getData("text") || "").trim();
      if (document.activeElement.id !== "supRefUrl" || !t) return;    // 画像URL欄は下で拾う
    }
    const f = [...(e.clipboardData?.items || [])].find((x) => x.type.startsWith("image/"));
    if (f) { e.preventDefault(); takeSupRefFile(f.getAsFile()); return; }
  });
  $("supRefUrl").onchange = () => {
    const u = $("supRefUrl").value.trim();
    if (!u) return;
    takeRefUrl(u).then((v) => {
      supRef = v; supDirty = true; $("supRefUrl").value = v; paintSupRef(); supCommit(true);
    });
  };
  $("supRefFile").onchange = () => {
    const f = $("supRefFile").files?.[0];
    if (f) takeSupRefFile(f);
    $("supRefFile").value = "";
  };
  $("btnColsDone").onclick = () => openColModal(false);
  $("btnColsReset").onclick = () => {
    if (!confirm("表示する列・並び順・項目名・幅・揃え・行の高さを既定に戻します。よろしいですか？")) return;
    data.cols = normCols(null);
    saveCols(); renderBody(); renderColModal();
    toast("列の設定を既定に戻しました");
  };
  $("btnSaveGh").onclick   = () => saveToGitHub(false);
  $("saveState").onclick   = () => { if (saveErr || dirty) saveToGitHub(false); };
  document.addEventListener("visibilitychange", () => { if (document.hidden) flushSave(); });
  window.addEventListener("pagehide", flushSave);
  window.addEventListener("beforeunload", (e) => {
    if (!dirty) return;
    flushSave();
    // 自動保存が効かない状況のときだけ、閉じる前に確認する
    if (!cfg.autoSave || !canSave() || saveErr) { e.preventDefault(); e.returnValue = ""; }
  });

  $("q").oninput      = (e) => { F().q = e.target.value; renderBody(); };
  $("qClear").onclick = () => { $("q").value = ""; F().q = ""; renderBody(); };


  $("rankClose").onclick     = closeRank;
  $("btnCancelRank").onclick = closeRank;
  $("btnSaveRank").onclick   = saveRank;
  $("btnDelRank").onclick    = deleteRank;
  $("btnToday").onclick      = () => { $("rChecked").value = today(); };
  $("rImage").oninput        = renderImgPrev;
  $("btnFetchImg").onclick   = async () => {
    const url = [$("rUrlAmz"), $("rUrl"), $("rUrlRak")]
      .map((el) => el.value.trim()).find(Boolean) || "";
    if (!url) { toast("先にURLを入力してください", true); return; }
    const btn = $("btnFetchImg");
    btn.disabled = true; btn.textContent = "取得中…";
    const found = await guessImage(url);
    btn.disabled = false; btn.textContent = "URLから取得";
    if (found) { $("rImage").value = found; renderImgPrev(); toast("画像を取得しました"); }
    else if (!asinOf(url)) toast("自動取得はAmazonの商品URL（/dp/…）のみ対応しています", true);
    else toast("画像が見つかりませんでした。手動でURLを貼ってください", true);
  };
  /* 楽天URL → ジャンル名（パンくず）。空のときだけ自動、ボタンならいつでも取り直し */
  $("rUrlRak").onchange   = () => {
    const w = weeklyFix(view, "urlRakuten", $("rUrlRak").value.trim());
    if (w !== $("rUrlRak").value.trim()) {
      $("rUrlRak").value = w;
      toast("楽天ランキングURLを週間に直しました");
    }
    fillGenre("urlRakuten", false);
  };
  $("btnGenre").onclick    = () => fillGenre("urlRakuten", true);
  $("rUrlAmz").onchange    = () => fillGenre("urlAmazon", false);
  $("btnGenreAmz").onclick = () => fillGenre("urlAmazon", true);
  $("btnGenreAll").onclick = runGenreAll;
  $("rSide").onchange = () => {
    $("rSide").className = "side-sel side-sel-lg " + SIDE($("rSide").value).cls;
  };
  $("rCatSel").onchange = () => {
    const o = catList(view).find((x) => x.v === $("rCatSel").value);
    $("rCatSel").className = "side-sel side-sel-lg " + (o ? o.cls : "sw-gray");
  };
  ["rUrl", "rUrlAmz", "rUrlRak"].forEach((id) => {
    $(id).onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); saveRank(); } };
  });

  $("cfgClose").onclick   = () => { $("cfgModal").hidden = true; };
  const saveCfgAndClose = () => { readCfgForm(); $("cfgModal").hidden = true; toast("設定を保存しました"); };
  $("btnSaveCfg").onclick    = saveCfgAndClose;
  $("btnSaveCfgTop").onclick = saveCfgAndClose;
  $("btnTestGh").onclick  = testConnection;
  $("btnImgTest").onclick = runImgTest;
  $("btnRestore").onclick = restoreFromHistory;
  /* 端末の控えの中身（v1.16.6） */
  $("btnStoreScan").onclick = renderStorePane;
  $("btnStoreTidy").onclick = () => {
    const freed = lsCleanup();
    toast(freed ? `古い控えを捨てて ${freed}KB 空きました` : "捨てられる古い控えはありませんでした");
    renderStorePane(); paintStoreBadge();
  };
  $("btnLabReset").onclick = () => {
    if (!confirm("ドロップダウンの文言と色を既定に戻します。よろしいですか？")) return;
    data.labels = normLabels(null);
    persistLocal(); markDirty(true); renderBody(); renderLabelEditor();
    toast("既定に戻しました");
  };

  /* サムネを押したら拡大表示 */
  document.addEventListener("click", (e) => {
    const img = e.target.closest("img.pick-thumb, .rank-tbl img.thumb");
    if (!img || img.classList.contains("broken")) return;
    const row = img.closest("tr");
    const title = row?.querySelector(".td-title, .c-name")?.textContent.trim() || "";
    const link  = row?.querySelector(".td-url a, .c-url a");
    openLightbox(img.currentSrc || img.src, title, link?.href || "");
  });
  $("lbClose").onclick = closeLightbox;
  $("lightbox").onclick = (e) => { if (e.target.closest(".lb-link")) return; closeLightbox(); };
  /* 設定内のタブ切り替え */
  $("cfgTabs").querySelectorAll(".cfg-tab").forEach((t) => {
    t.onclick = () => showCfgPane(t.dataset.pane);
  });
  /* 伏せ字の表示切り替え */
  document.querySelectorAll("[data-pw]").forEach((b) => {
    b.onclick = () => {
      const inp = $(b.dataset.pw);
      const show = inp.type === "password";
      inp.type = show ? "text" : "password";
      b.textContent = show ? "隠す" : "表示";
      b.title = b.ariaLabel = show ? "隠す" : "表示する";
      b.classList.toggle("on", show);
    };
  });
  $("cImgTest").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); runImgTest(); } };
  ["cOwner", "cRepo", "cBranch"].forEach((id) => {
    $(id).onblur = () => {
      const [o, r] = parseRepoInput($("cOwner").value, $("cRepo").value);
      $("cOwner").value = o; $("cRepo").value = r;
      $("cBranch").value = normId($("cBranch").value);
      const tmp = { ...cfg, owner: o, repo: r, branch: $("cBranch").value || "main" };
      const keep = cfg; cfg = tmp; renderCfgUrl(); cfg = keep;
    };
  });
  $("btnPullGh").onclick  = async () => {
    readCfgForm();
    $("cfgStatus").textContent = "読み込み中…";
    const ok = await pullFromGitHub(false);
    $("cfgStatus").textContent = ok ? "読み込み完了" : "読み込めませんでした";
  };

  ["rankModal", "cfgModal"].forEach((id) => {
    $(id).onclick = (e) => { if (e.target.id === id) $(id).hidden = true; };
  });
  $("colModal").onclick = (e) => { if (e.target.id === "colModal") openColModal(false); };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!$("lightbox").hidden) { closeLightbox(); return; }
      if (!$("supModal").hidden) {                              // 中身があれば確認が出る
        if (supDraft) cancelDraft(); else closeSupModal();
        return;
      }
      if (colModalOpen()) { openColModal(false); return; }
      ["rankModal", "cfgModal"].forEach((id) => ($(id).hidden = true));
    }
    if ((e.metaKey || e.ctrlKey) && e.key === "s") { e.preventDefault(); saveToGitHub(false); }
  });
  let fitTimer = null;
  window.addEventListener("resize", () => {
    syncHeadH();
    clearTimeout(fitTimer);
    fitTimer = setTimeout(fitColumns, 120);
  });
  watchHeadH();
  /* スクロール量でヘッダーを薄く（行ったり来たりしないよう閾値に幅を持たせる）。
     ヘッダーの高さはここで変わるので、--head-h も毎フレーム合わせ直す（v1.5.1）。
     ずれていると、ヘッダーと表の見出しの間にすき間ができて、そこから下の行が覗く。 */
  let headTick = 0;
  window.addEventListener("scroll", () => {
    const y = window.scrollY || 0;
    const on = document.body.classList.contains("scrolled");
    if (!on && y > 130) document.body.classList.add("scrolled");
    else if (on && y < 60) document.body.classList.remove("scrolled");
    if (!headTick) headTick = requestAnimationFrame(() => { headTick = 0; syncHeadH(); });
  }, { passive: true });
}

/* GitHubの現物を取ってくる（画面には反映しない） */
async function fetchRemote() {
  try {
    const res = await fetch(ghGetUrl(), { headers: ghHeaders(), cache: "no-store" });
    if (!res.ok) return null;
    const json = await res.json();
    return { data: normalize(JSON.parse(b64decode(json.content))), sha: json.sha };
  } catch { return null; }
}

async function boot() {
  loadCfg();
  loadCols();
  loadSort();
  bind();
  renderHeadBits();

  const local = await loadLocalAny();
  if (local) data = local;
  else {
    try {
      const res = await fetch(DATA_PATH + "?t=" + Date.now(), { cache: "no-store" });
      if (res.ok) data = normalize(await res.json());
    } catch { /* noop */ }
  }
  migrateColsFromLocal();
  lsCleanup();                      // 使い終わった古いキーは、起動のたびに捨てておく（v1.16.5）
  markDirty(false);
  renderAll();

  /* ここが肝心。GitHubの最新と突き合わせるまでは保存を解禁しない。
     この端末のlocalStorageが古いまま自動保存されると、他端末の変更を消してしまうため。 */
  if (cfgReady()) {
    const remote = await fetchRemote();
    if (remote) {
      sha = remote.sha;
      const localAt  = local?.updatedAt || "";
      const remoteAt = remote.data.updatedAt || "";
      if (!local || remoteAt >= localAt) {
        data = remote.data;                       // GitHubのほうが新しい（か同じ）
        remoteCount = totalCount();
        persistLocal(false); markDirty(false);
      } else {
        remoteCount = SECTIONS.reduce((t, sec) =>
          t + (remote.data.sections[sec.key]?.items.length || 0), 0) +
          Object.values(remote.data.sections).reduce((t, sc) =>
            t + sc.items.reduce((n, it) => n + it.picks.length, 0), 0);
        markDirty(true);                          // この端末のほうが新しい → あとで保存
        toast("この端末に未保存の変更があります。保存します");
      }
      renderAll();
    } else if (local) {
      markDirty(true);
    }
  } else if (local) {
    markDirty(true);
  }

  booting = false;
  if (dirty) scheduleAutoSave();
  shrinkStoredImages();                 // 既に入っている大きすぎる画像を一度だけ縮める（v1.12.1）
}

/* v1.12.0まで、長辺900px以下の画像はそのまま入れていたので、
   数百KBのスクリーンショットが生で残っていることがある。
   そのままだと毎回の保存がずっと重いので、一度だけ縮めて入れ直す。
   `data.cols.mig.imgShrink` で見張るので、端末ごとではなくデータごとに1回。 */
async function shrinkStoredImages() {
  const c = ensureCols();
  if ((c.mig ||= {}).imgShrink) return;
  const jobs = [];
  for (const r of allPicks()) {
    for (const k of ["refImage", "imageAmazon", "imageRakuten"]) {
      const v = r.p[k] || "";
      if (v.startsWith("data:") && v.length > IMG_BUDGET) jobs.push({ v, set: (x) => { r.p[k] = x; } });
    }
    for (const o of (r.p.suppliers || [])) {
      const v = o.img || "";
      if (v.startsWith("data:") && v.length > IMG_BUDGET) jobs.push({ v, set: (x) => { o.img = x; } });
    }
  }
  c.mig.imgShrink = 1;
  saveCols();
  if (!jobs.length) return;
  let before = 0, after = 0, done = 0;
  for (const j of jobs) {
    const small = await shrinkFromSrc(j.v);
    if (!small || small.length >= j.v.length) continue;   // 縮まなければ触らない
    before += j.v.length; after += small.length; done++;
    j.set(small);
  }
  if (!done) return;
  persistLocal(); markDirty(true); renderBody();
  const msg = `前から入っていた画像 ${done}枚を縮めました（${Math.round(before / 1024)}KB → ${Math.round(after / 1024)}KB）`;
  logLine("画像", msg);
  toast(msg);
}

document.addEventListener("DOMContentLoaded", boot);
