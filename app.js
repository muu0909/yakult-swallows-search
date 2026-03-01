/* Yakult Swallows Player Search (static)
   - Exact match for jersey number string (keeps leading zeros)
   - Candidate list for same numeric value (e.g., 24 -> 024)
   - Full-width/half-width normalization via NFKC
*/

const $ = (id) => document.getElementById(id);

const elQ = $("q");
const elClear = $("clear");
const elStatus = $("status");
const elExact = $("exactResults");
const elCand = $("candidateResults");

let players = [];
let byNo = new Map();

function normalizeInput(s) {
  if (s == null) return "";
  // NFKC: e.g., 全角数字→半角数字
  // Also trim and normalize spaces
  return String(s)
    .normalize("NFKC")
    .replace(/[\u3000\s]+/g, " ")
    .trim();
}

function normForName(s) {
  return normalizeInput(s)
    .toLowerCase()
    .replace(/\s+/g, "");
}

function isDigitsOnly(s) {
  return /^\d+$/.test(s);
}

function safeText(v) {
  return (v ?? "").toString().trim();
}

function row(key, val, asLink = false) {
  const v = safeText(val);
  if (!v) return "";
  if (asLink) {
    const esc = v.replace(/"/g, "&quot;");
    return `<div class="row"><div class="key">${key}</div><div class="val"><a href="${esc}" target="_blank" rel="noopener noreferrer">${esc}</a></div></div>`;
  }
  return `<div class="row"><div class="key">${key}</div><div class="val">${escapeHtml(v)}</div></div>`;
}

function escapeHtml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function renderCard(p) {
  const no = escapeHtml(safeText(p.no));
  const name = escapeHtml(safeText(p.name));
  const meta = [p.position, p.batsThrows].filter(Boolean).map(safeText).join(" / ");

  return `
  <article class="card">
    <div class="cardHeader">
      <span class="badge">背番号 <span class="no">${no}</span></span>
      <span class="name">${name}</span>
      ${meta ? `<span class="meta">${escapeHtml(meta)}</span>` : ""}
    </div>
    <div class="kv">
      ${row("ポジション", p.position)}
      ${row("投打", p.batsThrows)}
      ${row("選手ページURL", p.playerUrl, true)}
      ${row("ドラフト年（順位）", p.draft)}
      ${row("経歴（Spoftsnavi情報）", p.career)}
      ${row("コメント（Spoftsnavi情報）", p.comment)}
      ${row("追加情報", p.extra)}
      ${row("応援歌（歌詞）", p.song)}
    </div>
  </article>`;
}

function setEmpty(el, message) {
  el.innerHTML = `<div class="empty">${escapeHtml(message)}</div>`;
}

function render(queryRaw) {
  const q = normalizeInput(queryRaw);

  if (!q) {
    setEmpty(elExact, "背番号または選手名を入力してください。例：00 / 0 / 024 / 赤羽");
    setEmpty(elCand, "候補はここに表示されます。");
    return;
  }

  // If digits-only: jersey number mode
  if (isDigitsOnly(q)) {
    const exact = byNo.get(q);
    if (exact) {
      elExact.innerHTML = renderCard(exact);
    } else {
      setEmpty(elExact, `背番号「${q}」の完全一致は見つかりませんでした。`);
    }

    // Candidates: same numeric value, different notation (e.g., 24 -> 024)
    const n = parseInt(q, 10);
    const candidates = players
      .filter(p => {
        if (!p.no || !/^\d+$/.test(p.no)) return false;
        if (p.no === q) return false;
        return parseInt(p.no, 10) === n;
      })
      .sort((a,b) => (a.no.length - b.no.length) || a.no.localeCompare(b.no));

    if (candidates.length) {
      elCand.innerHTML = candidates.map(renderCard).join("\n");
    } else {
      setEmpty(elCand, "候補はありません。例：24 → 024 が存在する場合ここに表示されます。");
    }

    return;
  }

  // Name mode (partial match)
  const qn = normForName(q);
  const hits = players.filter(p => {
    const name = normForName(p.name || "");
    const yomi = normForName(p.yomi || "");
    return (name && name.includes(qn)) || (yomi && yomi.includes(qn));
  });

  if (hits.length) {
    elExact.innerHTML = hits.map(renderCard).join("\n");
  } else {
    setEmpty(elExact, `「${q}」に一致する選手は見つかりませんでした。`);
  }
  setEmpty(elCand, "名前検索時は候補表示はありません（背番号検索時のみ）。");
}

async function init() {
  try {
    const res = await fetch("players.json", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    players = await res.json();

    byNo = new Map(players.map(p => [String(p.no), p]));

    elStatus.textContent = `データ読み込み完了（${players.length}件）`;

    // Restore query from URL (?q=00)
    const url = new URL(location.href);
    const q0 = normalizeInput(url.searchParams.get("q") || "");
    if (q0) {
      elQ.value = q0;
    }

    render(elQ.value);

    // Instant render
    elQ.addEventListener("input", () => {
      // reflect to URL without reload
      const v = normalizeInput(elQ.value);
      const u = new URL(location.href);
      if (v) u.searchParams.set("q", v);
      else u.searchParams.delete("q");
      history.replaceState(null, "", u);
      render(v);
    });

    elClear.addEventListener("click", () => {
      elQ.value = "";
      const u = new URL(location.href);
      u.searchParams.delete("q");
      history.replaceState(null, "", u);
      elQ.focus();
      render("");
    });

    // PWA (optional)
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }

  } catch (e) {
    elStatus.textContent = `データ読み込みに失敗しました：${e.message}`;
    setEmpty(elExact, "players.json を読み込めませんでした。GitHub Pages配信設定やファイル配置を確認してください。");
    setEmpty(elCand, "-");
  }
}

init();
