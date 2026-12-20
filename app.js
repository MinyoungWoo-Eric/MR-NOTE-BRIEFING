/* MR Note Briefing PoC — single page, hash routes: #/ (briefing) and #/qa */
"use strict";

const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : "#");
const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
  stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  ext: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
};
const LEVEL = {
  green: ["Green · 허가사항·공식 근거 직접 확인", "국내 공식 허가사항·공공 기준 원문에서 인용 문장을 확인했습니다. 이 표시는 근거 확인 상태이며, 일반 의료정보의 안전성을 보증하지 않습니다."],
  yellow: ["Yellow · 학술 참고", "학술 참고용 · 국내 허가 범위 별도 확인 필요 · 디테일링 사용 금지"],
  red: ["Red · 답변 범위 밖", "답변 범위 밖 — Medical Information 의뢰가 필요합니다."],
};
const KIND = { mfds_label: "식약처 허가정보", dur: "식약처 DUR", hira: "심평원", pubmed: "PubMed", ctgov: "ClinicalTrials.gov", news: "뉴스" };

const state = { config: null, sel: { product: "", disease: "", module: "" }, briefing: null, busy: false, qa: {}, question: null };
try { Object.assign(state, JSON.parse(sessionStorage.getItem("mrnote") || "{}"), { config: null, busy: false }); } catch (_) {}
state.sel.module = state.sel.module || "all";
const persist = () => { try { sessionStorage.setItem("mrnote", JSON.stringify({ sel: state.sel, briefing: state.briefing, qa: state.qa, question: state.question })); } catch (_) {} };

function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 3200);
}

/* The page is static (GitHub Pages); every key lives in the Cloudflare Worker, never here. */
const API = String((window.MRNOTE_CONFIG && window.MRNOTE_CONFIG.WORKER_URL) || "").trim().replace(/\/+$/, "");
const getCode = () => { try { return sessionStorage.getItem("mrnote_code") || ""; } catch (_) { return ""; } };
const setCode = (v) => { try { v ? sessionStorage.setItem("mrnote_code", v) : sessionStorage.removeItem("mrnote_code"); } catch (_) {} };

async function api(path, body, raw) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (getCode()) headers["X-Access-Code"] = getCode();
  let r;
  try { r = await fetch(API + path, body ? { method: "POST", headers, body: JSON.stringify(body) } : { headers }); }
  catch (_) { throw new Error("API 서버(Cloudflare Worker)에 연결하지 못했습니다. config.js의 WORKER_URL과 Worker의 PAGES_URL을 확인하세요."); }
  if (r.status === 401) { setCode(""); setTimeout(route, 0); throw new Error("접근 코드가 맞지 않습니다. 다시 입력하세요."); }
  if (raw && r.ok) return r;
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.detail || `요청 실패 (${r.status})`);
  return data;
}

/* ---------------- theme ---------------- */
(function theme() {
  let t = "dark"; try { t = localStorage.getItem("theme") || "dark"; } catch (_) {}
  document.documentElement.dataset.theme = t;
  $("#themeBtn").addEventListener("click", () => {
    const n = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = n; try { localStorage.setItem("theme", n); } catch (_) {}
  });
})();

/* ---------------- audio (cloud MP3 or browser voice) ---------------- */
const player = {
  audio: null, mode: null, idx: 0, rate: 1, playing: false,
  setup(b) {
    this.stop(); this.audio = null; this.mode = null;
    if (!b || !b.script || !b.script.length) return;
    const browser = () => { this.mode = "speechSynthesis" in window ? "browser" : null; this.paint(); };
    if (b.tts === "google" || b.tts === "openai" || b.tts === "hf") {
      this.mode = "loading"; const id = b.id;
      api("/api/tts", { text: b.script.join(" ") }, true).then((r) => r.blob()).then((blob) => {
        if (!state.briefing || state.briefing.id !== id) return;
        this.mode = "mp3"; this.audio = new Audio(URL.createObjectURL(blob)); this.audio.preload = "metadata";
        ["timeupdate", "loadedmetadata", "ended", "pause", "play"].forEach((e) => this.audio.addEventListener(e, () => {
          if (e === "ended") this.playing = false; this.paint(); }));
        this.paint();
      }).catch((err) => { toast(`클라우드 음성 생성 실패 — 브라우저 음성을 사용합니다. (${err.message})`); browser(); });
    } else browser();
  },
  toggle() {
    if (this.mode === "loading") { toast("음성을 준비하는 중입니다."); return; }
    if (this.mode === "mp3") { if (this.audio.paused) { this.audio.playbackRate = this.rate; this.audio.play(); this.playing = true; } else { this.audio.pause(); this.playing = false; } }
    else if (this.mode === "browser") {
      const s = speechSynthesis;
      if (this.playing && !s.paused) { s.pause(); this.playing = false; }
      else if (s.paused && s.speaking) { s.resume(); this.playing = true; }
      else { this.playing = true; this.speak(); }
    }
    this.paint();
  },
  speak() {
    const lines = state.briefing.script; if (this.idx >= lines.length) { this.idx = 0; }
    const u = new SpeechSynthesisUtterance(lines[this.idx]);
    u.lang = "ko-KR"; u.rate = this.rate;
    const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.toLowerCase().startsWith("ko"));
    if (v) u.voice = v;
    u.onend = () => { if (!this.playing) return; this.idx += 1;
      if (this.idx < lines.length) this.speak(); else { this.playing = false; this.idx = 0; } this.paint(); };
    speechSynthesis.speak(u); this.paint();
  },
  stop() {
    if (this.mode === "mp3" && this.audio) { this.audio.pause(); this.audio.currentTime = 0; }
    if (this.mode === "browser") { this.playing = false; speechSynthesis.cancel(); this.idx = 0; }
    this.playing = false; this.paint();
  },
  setRate(r) {
    this.rate = r;
    if (this.mode === "mp3" && this.audio) this.audio.playbackRate = r;
    if (this.mode === "browser" && this.playing) { this.playing = false; speechSynthesis.cancel(); this.playing = true; this.speak(); }
    this.paint();
  },
  seek(v) { if (this.mode === "mp3" && this.audio && isFinite(this.audio.duration)) this.audio.currentTime = v; },
  isPlaying() { return this.mode === "mp3" ? (this.audio && !this.audio.paused) : this.playing; },
  paint() {
    const el = $("#player"); if (!el) return;
    const fmt = (s) => (isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "–:––");
    const playing = this.isPlaying();
    $("#playBtn").innerHTML = playing ? ICON.pause : ICON.play;
    $("#playBtn").setAttribute("aria-label", playing ? "일시정지" : "재생");
    const range = $("#seek"); range.disabled = this.mode !== "mp3";
    if (this.mode === "loading" || !this.mode) {
      $("#tCur").textContent = this.mode ? "음성 준비 중" : "이 브라우저는 음성 재생을 지원하지 않습니다"; $("#tAll").textContent = "";
    } else if (this.mode === "mp3" && this.audio) {
      range.max = isFinite(this.audio.duration) ? this.audio.duration : 0; range.value = this.audio.currentTime;
      $("#tCur").textContent = fmt(this.audio.currentTime); $("#tAll").textContent = fmt(this.audio.duration);
    } else {
      const n = state.briefing.script.length; range.max = n; range.value = this.idx + (playing ? 0.5 : 0);
      $("#tCur").textContent = `문장 ${Math.min(this.idx + 1, n)} / ${n}`; $("#tAll").textContent = "브라우저 음성 · 문장 단위 진행";
    }
    document.querySelectorAll("#speed button").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.rate) === this.rate)));
    document.querySelectorAll("#scriptList li").forEach((li, i) => li.classList.toggle("now", this.mode === "browser" && playing && i === this.idx));
    const drive = $("#driveNote"); if (drive) drive.hidden = !playing;
  },
};

/* ---------------- briefing page ---------------- */
function productOptions() {
  const ps = state.config.catalog.products;
  return `<option value="">전체 (질환 중심 검색)</option>` + ps.map((p) =>
    `<option value="${esc(p.id)}" ${state.sel.product === p.id ? "selected" : ""}>${esc(p.name)} (${esc(p.ingredient)})</option>`).join("");
}
function diseaseOptions() {
  const c = state.config.catalog; const prod = c.products.find((p) => p.id === state.sel.product);
  const opt = (d) => `<option value="${esc(d.id)}" ${state.sel.disease === d.id ? "selected" : ""}>${esc(d.name)}</option>`;
  let html = `<option value="">전체 (질환 미지정)</option>`;
  if (prod) {
    const all = c.disease_groups.flatMap((g) => g.items);
    html += `<optgroup label="${esc(prod.name)} 연관 질환 · 허가 범위 확인 필요">${all.filter((d) => prod.candidates.includes(d.id)).map(opt).join("")}</optgroup>`;
    html += `<optgroup label="그 밖의 질환 · 일반 연관 후보 아님">${all.filter((d) => !prod.candidates.includes(d.id)).map(opt).join("")}</optgroup>`;
  } else {
    html += c.disease_groups.map((g) => `<optgroup label="${esc(g.group)}">${g.items.map(opt).join("")}</optgroup>`).join("");
  }
  return html;
}
function moduleOptions() {
  return state.config.catalog.modules.map((m) =>
    `<option value="${esc(m.id)}" ${state.sel.module === m.id ? "selected" : ""}>${esc(m.name)}</option>`).join("");
}
function comboHint() {
  const c = state.config.catalog; const prod = c.products.find((p) => p.id === state.sel.product);
  if (!prod || !state.sel.disease) return "";
  return prod.candidates.includes(state.sel.disease)
    ? "연관 후보 질환입니다. 실제 허가 범위는 식약처 효능·효과로 확인합니다."
    : "⚠ 일반적인 연관 후보가 아닌 조합입니다. 결과에 허가 범위 확인 경고가 표시됩니다.";
}

function statusChips() {
  const s = state.config.status;
  const chip = (ok, label, title) => `<span class="chip ${ok ? "live" : "off"}" title="${esc(title)}">${esc(label)}</span>`;
  const tts = { google: "Google TTS", openai: "OpenAI TTS", hf: "MeloTTS (Hugging Face)", browser: "브라우저 음성" }[s.tts] || s.tts;
  return `<div class="chips" aria-label="연결 상태">
    ${chip(s.data_go_kr, `식약처·심평원 API ${s.data_go_kr ? "연결" : "미설정"}`, "data.go.kr 인증키")}
    <span class="chip live">PubMed · CT.gov</span>
    ${chip(true, s.naver_news ? "뉴스 API" : "뉴스 사전 저장분", "")}
    ${chip(s.tts !== "browser", tts, "")}
  </div>`;
}

function renderGate(v) {
  v.innerHTML = `<div class="card"><div class="card-head"><h2>팀 접근 코드</h2>${statusChips()}</div>
    <form class="gate" id="gateForm">
      <div class="field"><label for="codeIn">팀에서 공유받은 접근 코드를 입력하세요. 이 탭을 닫으면 지워집니다.</label>
        <input id="codeIn" type="password" autocomplete="off" required></div>
      <button class="btn btn-primary" type="submit">확인</button>
    </form></div>`;
  $("#gateForm").addEventListener("submit", async (e) => {
    e.preventDefault(); setCode($("#codeIn").value.trim());
    try { await api("/api/ping"); route(); } catch (err) { setCode(""); toast(err.message); }
  });
}

function renderBriefing() {
  const v = $("#viewBriefing");
  $("#pageTitle").textContent = "AI Briefing Card";
  if (!getCode()) { renderGate(v); return; }
  v.innerHTML = `
    <div class="card">
      <div class="card-head"><h2>브리핑 조건</h2>${statusChips()}</div>
      <form class="tag-form" id="tagForm">
        <div class="field"><label for="selProduct">제품</label><select id="selProduct">${productOptions()}</select></div>
        <div class="field"><label for="selDisease">질환</label><select id="selDisease">${diseaseOptions()}</select></div>
        <div class="field"><label for="selModule">모듈 유형</label><select id="selModule" required>${moduleOptions()}</select></div>
        <button class="btn btn-primary" id="genBtn" type="submit" ${state.busy ? "disabled aria-busy=\"true\"" : ""}>
          ${state.busy ? '<span class="spinner" aria-hidden="true"></span>생성 중' : "브리핑 생성"}</button>
      </form>
      <p class="field hint" id="comboHint">${esc(comboHint())}</p>
    </div>
    <div id="result">${state.busy ? loadingHtml() : state.briefing ? resultHtml(state.briefing) : introHtml()}</div>`;
  $("#selProduct").addEventListener("change", (e) => { state.sel.product = e.target.value; $("#selDisease").innerHTML = diseaseOptions(); $("#comboHint").textContent = comboHint(); persist(); });
  $("#selDisease").addEventListener("change", (e) => { state.sel.disease = e.target.value; $("#comboHint").textContent = comboHint(); persist(); });
  $("#selModule").addEventListener("change", (e) => { state.sel.module = e.target.value; persist(); });
  $("#tagForm").addEventListener("submit", generate);
  bindResult();
}

function introHtml() {
  return `<div class="card"><p class="empty">제품·질환·모듈 유형을 고르고 <b>브리핑 생성</b>을 누르세요.
    제품을 고르면 연관 질환이 위쪽에 묶여 표시됩니다. 연관 후보도 허가 범위로 자동 인정되지 않습니다.</p></div>`;
}
const STEPS = ["근거 수집", "AI 요약", "출처 검증", "음성 생성"];
function loadingHtml() {
  return `<div class="card" aria-busy="true"><div class="card-head"><h3>브리핑 생성 중</h3></div>
    <div class="steps" id="steps">${STEPS.map((s, i) => `<span class="${i === 0 ? "on" : ""}">${i + 1}. ${s}</span>`).join("")}</div>
    <div class="skeleton" style="width:80%"></div><div class="skeleton" style="width:60%"></div><div class="skeleton" style="width:70%"></div></div>`;
}

async function generate(e) {
  e.preventDefault();
  if (!state.sel.module) { toast("모듈 유형을 선택하세요."); $("#selModule").focus(); return; }
  if (!state.sel.product && !state.sel.disease) { toast("제품 또는 질환 중 하나 이상을 선택하세요."); return; }
  player.stop(); state.busy = true; renderBriefing();
  let step = 0; const timer = setInterval(() => { step = Math.min(step + 1, STEPS.length - 1);
    document.querySelectorAll("#steps span").forEach((s, i) => s.classList.toggle("on", i === step)); }, 4000);
  try {
    state.briefing = await api("/api/briefing", { product: state.sel.product, disease: state.sel.disease, module: state.sel.module });
    state.qa = {}; persist();
  } catch (err) { toast(err.message); }
  finally { clearInterval(timer); state.busy = false; renderBriefing(); player.setup(state.briefing); player.paint(); $("#result").focus?.(); }
}

function originChip(meta) {
  if (!meta) return "";
  if (meta.origin === "live") return `<span class="chip live">실시간 조회</span>`;
  return `<span class="chip saved">사전 저장 · 확인일 ${esc(meta.retrieved_at || "-")}</span>`;
}

function resultHtml(b) {
  const pairCls = { verified: "ok", not_found: "warn", pending: "warn" }[b.pair.state] || "";
  const banners = [];
  if (b.pair.state !== "n/a") banners.push(`<div class="banner ${pairCls}"><b>허가 범위</b> ${esc(b.selection.product)} × ${esc(b.selection.disease)} — ${esc(b.pair.label)}</div>`);
  if (b.module_note) banners.push(`<div class="banner warn">${esc(b.module_note)}</div>`);
  if (b.llm_error) banners.push(`<div class="banner err"><b>AI 요약을 만들지 못했습니다.</b> ${esc(b.llm_error)} 아래는 검색된 원문 목록입니다.</div>`);
  if (b.tts_error) banners.push(`<div class="banner warn">클라우드 음성 생성 실패로 브라우저 음성을 사용합니다. (${esc(b.tts_error)})</div>`);
  if (b.dropped_count) banners.push(`<div class="banner">출처 검증을 통과하지 못한 AI 문장 ${b.dropped_count}개를 화면에서 제외했습니다.</div>`);

  const news = b.news.length ? b.news.map((n) => `
      <article class="item">
        <h4>${esc(n.meta.title)}</h4>
        <p>${esc(n.summary)}</p>
        <div class="meta"><span>${esc(n.meta.published)}</span><span>${esc(n.meta.meta.source)}</span>
          <span class="chip">${esc(n.meta.meta.info_type || "뉴스")}</span>${n.ai === false ? '<span class="chip">기사 요약문</span>' : ""}${originChip(n.meta)}
          <a class="ext" href="${esc(safeUrl(n.meta.url))}" target="_blank" rel="noopener noreferrer">원문 ${ICON.ext}</a></div>
      </article>`).join("") : `<p class="empty">선택한 조건에 해당하는 최근 소식을 확인하지 못했습니다</p>`;
  const list = b.news_list || [];
  const newsMore = list.length ? `<details class="news-more"><summary>뉴스 모음 보기 · 최근 ${list.length}건</summary>
      <ol>${list.map((n) => `<li><a class="ext" href="${esc(safeUrl(n.url))}" target="_blank" rel="noopener noreferrer">${esc(n.title)} ${ICON.ext}</a>
        <div class="meta"><span>${esc(n.published)}</span><span>${esc(n.source)}</span></div></li>`).join("")}</ol>
      <p class="meta">화이트리스트 의약 전문 매체 기사만, 최신순으로 표시합니다. 내용은 원문에서 확인하세요.</p></details>` : "";
  const windowChip = b.news.length && b.news_window && b.news_window > 7
    ? `<span class="chip saved">검색 기간 확대 · 최근 ${b.news_window}일 기준</span>` : b.news.length ? `<span class="chip">최근 7일</span>` : "";

  const won = (n) => `${Number(n).toLocaleString("ko-KR")}원`;
  const priceRows = b.price_table || [];
  const priceBody = priceRows.length ? priceRows.map((r) => `
      <article class="item">
        <h4>${esc(r.item)}</h4>
        <div class="meta"><span class="price-tag">상한금액 <strong>${won(r.price)}</strong><em>/ ${esc(r.spec)}</em></span><span class="chip ${r.pay === "급여" ? "green" : ""}">${esc(r.pay || "급여구분 없음")}</span>
          <span>적용 ${esc(r.since)}~</span>${r.rx ? `<span>${esc(r.rx)}</span>` : ""}${r.subst ? `<span>대체가능: ${esc(r.subst)}</span>` : ""}${r.code ? `<span>보험코드 ${esc(r.code)}</span>` : ""}</div>
        ${r.costs.length ? `<div class="price-wrap"><table class="price"><thead><tr><th>1일 복용</th>${r.costs[0].days.map((d) => `<th>${d.days}일</th>`).join("")}</tr></thead>
          <tbody>${r.costs.map((c) => `<tr><th>${c.per_day}정${c.per_day > 1 ? ' <span class="chip yellow">허가 용량 확인</span>' : ""}</th>${c.days.map((d) =>
            `<td>${won(d.drug)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
          : `<p class="meta">규격이 1정 단위가 아니어서 처방기간별 계산을 생략했습니다.</p>`}
      </article>`).join("") + `<p class="meta" style="margin-top:8px">${esc(b.price_note)}</p>`
    : `<p class="empty">현재 적용 중인 약가 정보를 확인하지 못했습니다</p>`;
  const isPrice = b.ids && b.ids.module === "price";

  const relCls = { direct: "green", needs_check: "yellow", possible_off_label: "red" };
  const evid = b.evidence.length ? b.evidence.map((x) => {
    const m = x.meta; const id = x.source_id.startsWith("PUB:") ? m.meta.info_type : x.source_id.replace("PMID:", "PMID ").replace("NCT:", "");
    const scope = m.meta.scope ? `<span class="chip">${esc(m.meta.scope)}</span>` : "";
    return `<article class="item">
        <h4>${esc(m.title)}</h4>
        <p>${esc(x.key_result)}</p>
        <div class="meta"><span>${esc(x.study_type)}</span><span>${esc(m.published)}</span><span>${esc(id)}</span>${scope}${originChip(m)}</div>
        <div class="meta"><span class="chip ${relCls[x.label_relation] || "yellow"}">${esc(x.label_relation_text)}</span>
          <a class="ext" href="${esc(safeUrl(m.url))}" target="_blank" rel="noopener noreferrer">원문 ${ICON.ext}</a></div>
      </article>`; }).join("") : `<p class="empty">선택한 조건에 해당하는 신규 논문·임상시험을 확인하지 못했습니다</p>`;

  const qs = b.questions.length ? b.questions.map((q, i) => `
      <button class="q-btn" type="button" data-q="${i}">
        <span><span class="q-label">Q${i + 1}. ${esc(q.text)}</span>
        ${q.needs_medical_review ? '<span class="chip yellow">Medical 검토 필요</span>' : ""}</span>${ICON.chev}</button>`).join("")
    : `<p class="empty">근거로 답할 수 있는 예상 질문을 만들지 못했습니다.</p>`;

  const raw = (b.raw_titles || []).length ? `<div class="card"><div class="card-head"><h3>검색된 원문 (AI 요약 없음)</h3></div>
      ${b.raw_titles.map((r) => `<div class="item"><div class="meta"><span class="chip">${esc(KIND[r.kind] || r.kind)}</span>
      <a class="ext" href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener noreferrer">${esc(r.title)} ${ICON.ext}</a></div></div>`).join("")}</div>` : "";

  const audio = b.script && b.script.length ? `
    <div class="card player" id="player">
      <div class="card-head"><h3>음성 브리핑 · AI 생성 음성</h3><span class="chip">${esc(b.selection.product)} · ${esc(b.selection.module)}</span></div>
      <div class="player-row">
        <button class="play-btn" id="playBtn" type="button" aria-label="재생">${ICON.play}</button>
        <button class="ctl-btn" id="stopBtn" type="button" aria-label="정지">${ICON.stop}</button>
        <div class="progress">
          <input id="seek" type="range" min="0" step="0.1" value="0" aria-label="재생 위치" disabled>
          <div class="time"><span id="tCur">0:00</span><span id="tAll">–:––</span></div>
        </div>
        <div class="speed" id="speed" role="group" aria-label="재생 속도">
          ${[1, 1.25, 1.5].map((r) => `<button type="button" data-rate="${r}" aria-pressed="${r === 1}">${r.toFixed(r === 1 ? 1 : 2)}x</button>`).join("")}
        </div>
      </div>
      <p class="player-note" id="driveNote" hidden>재생 중입니다. 운전 중에는 화면을 조작하지 말고, 주차 후 화면에서 확인하세요.</p>
      <details class="script"><summary>스크립트 보기 (화면 문장과 같은 내용)</summary>
        <ol id="scriptList">${b.script.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></details>
    </div>` : "";

  const sources = `<details class="card"><summary style="cursor:pointer;min-height:32px">데이터 출처 상태</summary>
      <div class="chips" style="margin-top:10px">${(b.sources || []).map((s) => {
        const cls = { live: "live", cache: "saved", snapshot: "saved", empty: "", error: "off" }[s.state] || "";
        const label = { live: "실시간", cache: "저장된 근거", snapshot: "사전 저장", empty: "결과 없음", error: "오류" }[s.state] || s.state;
        return `<span class="chip ${cls}" title="${esc(s.message || "")}">${esc(s.source)} · ${label}${s.count ? ` ${s.count}` : ""}</span>`; }).join("")}</div>
      ${(b.sources || []).filter((s) => s.message).map((s) => `<p class="meta">${esc(s.source)}: ${esc(s.message)}</p>`).join("")}
    </details>`;

  return `<div class="grid grid-2">
      <div class="span-2 grid">${banners.join("")}</div>
      <div class="span-2">${audio}</div>
      <section class="card" aria-labelledby="hNews"><div class="card-head"><h3 id="hNews"><span class="section-num">1</span>최근 소식 <span style="font-size:13px;font-weight:400;color:var(--muted)">(뉴스 기사)</span></h3>${windowChip}</div>${news}${newsMore}</section>
      <section class="card" aria-labelledby="hEv"><div class="card-head"><h3 id="hEv"><span class="section-num">2</span>신규 근거${isPrice ? ' <span style="font-size:13px;font-weight:400;color:var(--muted)">(약가 정보)</span>' : ""}</h3></div>${isPrice ? priceBody : evid}</section>
      ${!isPrice && priceRows.length ? `<section class="card span-2" aria-labelledby="hPrice"><div class="card-head"><h3 id="hPrice">약가 정보</h3></div>${priceBody}</section>` : ""}
      <section class="card span-2" aria-labelledby="hQ"><div class="card-head"><h3 id="hQ"><span class="section-num">3</span>예상 질문</h3>
        <span class="meta">질문을 누르면 근거 기반 Q&amp;A로 이동합니다</span></div>${qs}</section>
      <div class="span-2">${raw}${sources}</div>
    </div>`;
}

function bindResult() {
  const b = state.briefing; if (!b || state.busy) return;
  document.querySelectorAll(".q-btn").forEach((btn) => btn.addEventListener("click", () => {
    if (player.isPlaying()) { toast("재생을 멈춘 뒤 질문을 확인하세요. (운전 중 조작 방지)"); return; }
    const q = b.questions[Number(btn.dataset.q)];
    state.question = { text: q.text, source_ids: q.source_ids }; persist(); location.hash = "#/qa";
  }));
  if (!$("#player")) return;
  $("#playBtn").addEventListener("click", () => player.toggle());
  $("#stopBtn").addEventListener("click", () => player.stop());
  $("#seek").addEventListener("input", (e) => player.seek(Number(e.target.value)));
  document.querySelectorAll("#speed button").forEach((x) => x.addEventListener("click", () => player.setRate(Number(x.dataset.rate))));
}

/* ---------------- Q&A page ---------------- */
async function renderQa() {
  const v = $("#viewQa"); const b = state.briefing;
  $("#pageTitle").textContent = "Evidence-Based Q&A";
  if (!b || !state.question || !getCode()) { location.hash = "#/"; return; }
  const key = state.question.text;
  const res = state.qa[key];
  v.innerHTML = `
    <button class="back" type="button" id="backBtn">${ICON.back}브리핑으로 돌아가기</button>
    <div class="card" style="margin-top:8px">
      <div class="chips" style="margin-bottom:10px"><span class="chip">질환 ${esc(b.selection.disease)}</span>
        <span class="chip">제품 ${esc(b.selection.product)}</span><span class="chip">모듈 ${esc(b.selection.module)}</span>
        <span class="chip">MR 내부 참고용</span></div>
      <form class="qa-input" id="qaForm">
        <label for="qText" class="meta">질문 (수정하거나 직접 입력할 수 있습니다)</label>
        <textarea id="qText" maxlength="300">${esc(state.question.text)}</textarea>
        <div><button class="btn btn-primary" type="submit" ${res === "loading" ? "disabled" : ""}>근거 확인</button></div>
      </form>
    </div>
    <div id="qaResult" style="margin-top:16px">${res === "loading" || !res ? loadingQa() : typeof res === "string" ? `<div class="banner err">${esc(res)}</div>` : qaHtml(res)}</div>
    <div class="card" style="margin-top:16px"><div class="card-head"><h3>Medical Information 의뢰 안내</h3></div>
      <p style="margin:0;font-size:14.5px">공식 자료로 충분히 답할 수 없거나 허가 외 내용이 포함된 질문은 사내 Medical Information 절차로 의뢰하세요.
      이 화면의 내용은 HCP에게 제시·전달하지 않으며, 홍보 문구나 제품 추천으로 사용하지 않습니다.</p></div>`;
  $("#backBtn").addEventListener("click", () => { location.hash = "#/"; });
  $("#qaForm").addEventListener("submit", (e) => { e.preventDefault();
    const t = $("#qText").value.trim(); if (!t) { toast("질문을 입력하세요."); return; }
    const sameQ = t === state.question.text;
    state.question = { text: t, source_ids: sameQ ? state.question.source_ids : [] };
    delete state.qa[t]; persist(); renderQa(); });
  if (!res) {
    state.qa[key] = "loading"; renderQa();
    try { state.qa[key] = await api("/api/qa", { ids: b.ids, question: key,
      source_ids: (state.question.source_ids || []).length ? state.question.source_ids : b.evidence_ids,
      news: b.news.map((n) => n.meta) }); }
    catch (err) { state.qa[key] = err.message; }
    persist(); if (location.hash.startsWith("#/qa")) renderQa();
  }
}
const loadingQa = () => `<div class="card" aria-busy="true"><div class="card-head"><h3>근거 확인 중</h3></div>
  <div class="steps"><span class="on">허가정보·DUR 조회</span><span>답변 작성</span><span>인용 문장 대조</span></div>
  <div class="skeleton" style="width:85%"></div><div class="skeleton" style="width:65%"></div></div>`;

function qaHtml(r) {
  const [title, text] = LEVEL[r.level];
  const idx = {}; r.citations.forEach((c, i) => { if (!(c.source_id in idx)) idx[c.source_id] = i + 1; });
  const claims = r.claims.length ? `<div class="card"><div class="card-head"><h3>근거 기반 요약</h3><span class="chip">AI 생성 · 검증된 인용만 표시</span></div>
      <ul class="claims">${r.claims.map((c) => `<li>${esc(c.text)}${c.source_ids.filter((s) => idx[s]).map((s) =>
        `<sup class="ref"><a href="#cite-${idx[s]}" aria-label="근거 ${idx[s]}">[${idx[s]}]</a></sup>`).join("")}</li>`).join("")}</ul></div>` : "";
  const cite = (c, i) => `
    <details class="cite ${c.level}" id="cite-${i + 1}" ${i < 2 ? "open" : ""}>
      <summary><span class="chip ${c.level}">[${i + 1}] ${c.level === "green" ? "Green · 공식 근거" : "Yellow · 학술 참고"}</span>${esc(c.title)}</summary>
      <blockquote>“${esc(c.quote)}”</blockquote>
      <dl class="kv">
        <dt>문서명</dt><dd>${esc(c.title)}</dd>
        <dt>근거 항목</dt><dd>${esc([c.section, c.article].filter(Boolean).join(" › ") || KIND[c.kind] || "-")}</dd>
        <dt>출처 URL</dt><dd><a class="ext" href="${esc(safeUrl(c.url))}" target="_blank" rel="noopener noreferrer">${esc(c.url)} ${ICON.ext}</a></dd>
        <dt>발행·개정일</dt><dd>${esc(c.published || "확인 불가")}</dd>
        <dt>조회일</dt><dd>${esc(c.retrieved_at)} ${c.origin === "live" ? "" : "(저장된 근거)"}</dd>
        <dt>뒷받침 여부</dt><dd>${c.supports === "direct" ? "답변을 직접 뒷받침" : "부분적으로 관련"}</dd>
        ${c.scope ? `<dt>검토 범위</dt><dd>${esc(c.scope)}</dd>` : ""}
      </dl>
    </details>`;
  const off = r.citations.map((c, i) => [c, i]).filter(([c]) => c.level === "green");
  const lit = r.citations.map((c, i) => [c, i]).filter(([c]) => c.level !== "green");
  return `<div class="grid">
    <div class="level ${r.level}" role="status"><h2><span class="lvl-dot" aria-hidden="true"></span>${esc(title)}</h2><p>${esc(text)}</p>
      ${r.reason ? `<p class="meta" style="margin-top:6px">사유: ${esc(r.reason)}</p>` : ""}</div>
    ${claims}
    ${off.length ? `<div class="card"><div class="card-head"><h3>직접 인용한 허가사항·공식 근거</h3></div>${off.map(([c, i]) => cite(c, i)).join("")}</div>` : ""}
    ${lit.length ? `<div class="card"><div class="card-head"><h3>관련 참고 논문·임상시험</h3><span class="chip yellow">디테일링 사용 금지</span></div>${lit.map(([c, i]) => cite(c, i)).join("")}</div>` : ""}
    ${r.pair && r.pair.state !== "n/a" ? `<div class="banner ${r.pair.state === "verified" ? "ok" : "warn"}"><b>허가 범위 관련 주의</b> ${esc(r.pair.label)}</div>` : ""}
  </div>`;
}

/* ---------------- router ---------------- */
function route() {
  const qa = location.hash.startsWith("#/qa");
  $("#viewBriefing").hidden = qa; $("#viewQa").hidden = !qa;
  if (qa) renderQa(); else { renderBriefing(); player.paint(); }
  window.scrollTo(0, 0);
}

function checkHtml(rows) {
  return `<div class="card"><div class="card-head"><h3>연결 점검 결과</h3></div>${rows.map((x) => `
    <div class="item"><div class="meta"><span class="chip ${x.ok ? "live" : "off"}">${x.ok ? "OK" : "확인 필요"}</span><b>${esc(x.name)}</b></div>
    <p>${esc(x.msg)}</p></div>`).join("")}</div>`;
}

(async function init() {
  $("#checkBtn").addEventListener("click", async () => {
    if (!getCode()) { toast("먼저 접근 코드를 입력하세요."); return; }
    if (location.hash.startsWith("#/qa")) location.hash = "#/";
    toast("연결 점검 중입니다. 30초 정도 걸릴 수 있습니다.");
    try { const r = await api("/api/check"); const box = $("#result"); if (box) box.innerHTML = checkHtml(r.rows); }
    catch (e) { toast(e.message); }
  });
  if (!API) {
    $("#viewBriefing").innerHTML = `<div class="banner err"><b>API 주소가 비어 있습니다.</b> 저장소의 config.js에 Cloudflare Worker 주소(WORKER_URL)를 넣어 주세요. README 6단계를 참고하세요.</div>`;
    return;
  }
  try { state.config = await api("/api/config"); }
  catch (e) { $("#viewBriefing").innerHTML = `<div class="banner err">서버에 연결하지 못했습니다: ${esc(e.message)}</div>`; return; }
  $("#statusLine").textContent = `LLM 모델 ${state.config.status.llm_model}`;
  if (state.briefing && getCode()) player.setup(state.briefing);
  window.addEventListener("hashchange", route);
  if ("speechSynthesis" in window) speechSynthesis.onvoiceschanged = () => {};
  route();
})();
