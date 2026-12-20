// Run: node --test worker.test.mjs   (Node 18+; no install needed). External APIs are mocked.
import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.js";

const PAGES = "https://example.github.io/mr-note-briefing";
const env = { ACCESS_CODE: "team-code-1", PAGES_URL: PAGES, ANTHROPIC_API_KEY: "sk-ant-SECRET",
  DATA_GO_KR_SERVICE_KEY: "DGK-SECRET", TTS_PROVIDER: "browser" };
const doc = (articles) => `<DOC><SECTION title="">${articles.map(([t, p]) =>
  `<ARTICLE title="${t}"><PARAGRAPH tagName="p"><![CDATA[${p}]]></PARAGRAPH></ARTICLE>`).join("")}</SECTION></DOC>`;

let llm = { briefing: null, qa: null, stop: "end_turn" }, llmCalls = 0;
const naverItems = Array.from({ length: 14 }, (_, i) => ({ title: `<b>노바스크</b> 기사 ${i + 1}`, description: `요약 ${i + 1}`,
  originallink: i === 13 ? "https://blog.example.com/x" : `https://www.dailypharm.com/news/${i + 1}`,
  pubDate: new Date(Date.now() - i * 864e5).toUTCString() }));
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  const ok = (body, type = "application/json") => new Response(typeof body === "string" ? body : JSON.stringify(body), { status: 200, headers: { "Content-Type": type } });
  if (u.includes("DrugPrdtPrmsnInfoService08")) return ok({ header: { resultCode: "00" }, body: { items: [{
    ITEM_SEQ: "199", ITEM_NAME: "노바스크정5밀리그램", ENTP_NAME: "테스트",
    EE_DOC_DATA: doc([["1.", "고혈압 테스트 효능 문장"]]),
    UD_DOC_DATA: doc([["1. 성인", "1일 1회 투여한다."], ["2. 고령자", "고령자에게는 저용량부터 신중히 투여한다."]]) }] } });
  if (u.includes("DURPrdlstInfoService03")) return ok({ header: { resultCode: "00" }, body: { items: [] } });
  if (u.includes("dgamtCrtrInfoService1.2")) return ok(`<response><header><resultCode>00</resultCode><resultMsg>NORMAL SERVICE.</resultMsg></header><body><items>
    <item><itmNm>노바스크정5밀리그램(암로디핀베실산염)</itmNm><mnfEntpNm>비아트리스코리아</mnfEntpNm><mxCprc>500</mxCprc><adtStaDd>20250101</adtStaDd></item>
    <item><itmNm>리피토플러스정10/10밀리그램</itmNm><mxCprc>900</mxCprc></item>
    <item><itmNm>리피토정10밀리그램</itmNm><mxCprc>700</mxCprc><nomNm>1</nomNm><unit>정</unit><payTpNm>급여</payTpNm><adtStaDd>20250101</adtStaDd></item>
    <item><itmNm>리피토정40밀리그램</itmNm><mxCprc>0</mxCprc><payTpNm>삭제</payTpNm></item>
    <item><itmNm>무관한정</itmNm><mxCprc>1</mxCprc></item></items></body></response>`, "text/xml");
  if (u.includes("DrugSafeLetterService02")) return ok({ header: { resultCode: "00" }, body: { items: [
    { TITLE: "의약품 정보 서한 배포 알림[암로디핀 함유 제제]", PBANC_YMD: "2026-11-02", SMRY: "암로디핀 함유 제제 사용상의 주의사항 변경 안내" }] } });
  if (u.includes("ClncExamPlanDtlService03")) return ok(`<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg>
    <returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg><returnReasonCode>30</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>`, "text/xml");
  if (u.includes("apis.data.go.kr")) return ok({ header: { resultCode: "00" }, body: { items: [] } });
  if (u.includes("esearch.fcgi")) return ok({ esearchresult: { idlist: ["12345678"] } });
  if (u.includes("efetch.fcgi")) return ok(`<PubmedArticleSet><PubmedArticle><PMID>12345678</PMID><Journal><Title>J Test</Title></Journal>
    <ArticleTitle>Test trial</ArticleTitle><AbstractText Label="RESULTS">Amlodipine lowered blood pressure in older adults.</AbstractText>
    <PubDate><Year>2025</Year></PubDate><PublicationType>Randomized Controlled Trial</PublicationType></PubmedArticle></PubmedArticleSet>`, "text/xml");
  if (u.includes("clinicaltrials.gov")) return ok({ studies: [] });
  if (u.startsWith(PAGES)) return ok([]);
  if (u.includes("naverapihub.apigw.ntruss.com")) return ok({ items: u.includes(encodeURIComponent("암로디핀")) ? naverItems.slice(0, 2) : naverItems });
  if (u.includes("api.anthropic.com")) {
    llmCalls++;
    const req = JSON.parse(init.body);
    assert.ok(!req.tools && req.output_config.format.type === "json_schema");
    const props = req.output_config.format.schema.properties;
    const out = props.script ? llm.briefing : props.ok ? { ok: true } : llm.qa;
    return ok({ stop_reason: llm.stop, content: [{ type: "text", text: llm.stop === "max_tokens" ? JSON.stringify(out).slice(0, 10) : JSON.stringify(out) }] });
  }
  throw new Error("unexpected fetch " + u);
};

const call = (path, body, { code = env.ACCESS_CODE, origin = new URL(PAGES).origin } = {}) => worker.fetch(new Request("https://w.example" + path, {
  method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined,
  headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(code ? { "X-Access-Code": code } : {}), ...(origin ? { Origin: origin } : {}) },
}), env);

test("config is public and lists Vascepa, 고중성지방혈증, 병용요법", async () => {
  const r = await call("/api/config", null, { code: "" });
  const d = await r.json();
  assert.equal(r.status, 200);
  assert.ok(d.catalog.products.some((p) => p.id === "vascepa" && p.candidates.includes("htg")));
  assert.ok(d.catalog.modules.some((m) => m.id === "combo"));
  assert.ok(!d.catalog.products.some((p) => p.name === "브리디온"));
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), "https://example.github.io");
  assert.ok(!JSON.stringify(d).includes("SECRET"));
});

test("access code and origin are enforced", async () => {
  assert.equal((await call("/api/briefing", { product: "norvasc", module: "safety" }, { code: "" })).status, 401);
  assert.equal((await call("/api/briefing", { product: "norvasc", module: "safety" }, { code: "wrong-code1" })).status, 401);
  assert.equal((await call("/api/briefing", { product: "norvasc", module: "safety" }, { origin: "https://evil.example" })).status, 403);
  assert.equal((await call("/api/ping")).status, 200);
});

test("briefing keeps only sentences backed by retrieved sources", async () => {
  llm.briefing = {
    news: [], evidence: [{ source_id: "PMID:12345678", key_result: "혈압 감소", study_type: "RCT", label_relation: "direct" },
      { source_id: "PMID:99999999", key_result: "fake", study_type: "RCT", label_relation: "direct" }],
    questions: [{ text: "고령 환자에서 용량 조절이 필요한가?", source_ids: ["MFDS-LBL:199:UD"], needs_medical_review: false }],
    script: [{ sentence: "PMID 99999999 연구에서 효과가 있었습니다.", source_ids: ["PMID:12345678"] },
      { sentence: "고령자는 저용량부터 시작합니다.", source_ids: ["MFDS-LBL:199:UD"] }],
  };
  const r = await call("/api/briefing", { product: "norvasc", disease: "htn", module: "safety" });
  const b = await r.json();
  assert.equal(r.status, 200);
  assert.equal(b.pair.state, "verified");
  assert.deepEqual(b.evidence.map((x) => x.source_id), ["PMID:12345678"]);
  assert.equal(b.evidence[0].label_relation, "direct"); // pair verified, so kept
  assert.equal(b.dropped_count, 2);
  assert.equal(b.script.filter((s) => s.includes("99999999")).length, 0);
  assert.ok(!JSON.stringify(b).includes("SECRET"));
});

test("Q&A: verbatim label quote is Green, altered quote is Red, superiority question never reaches the LLM", async () => {
  const ids = { product: "norvasc", disease: "htn", module: "safety" };
  llm.qa = { answerable: true, claims: [{ text: "고령자는 저용량부터 신중히 투여합니다.", source_ids: ["MFDS-LBL:199:UD"] }],
    citations: [{ source_id: "MFDS-LBL:199:UD", quote: "고령자에게는 저용량부터 신중히 투여한다.", supports: "direct" }] };
  const g = await (await call("/api/qa", { ids, question: "고령 환자 용량 조절이 필요한가?", source_ids: ["PMID:12345678"] })).json();
  assert.equal(g.level, "green");
  assert.equal(g.citations[0].article, "2. 고령자");

  llm.qa = { ...llm.qa, citations: [{ source_id: "MFDS-LBL:199:UD", quote: "고령자도 용량 조절이 필요 없다.", supports: "direct" }] };
  assert.equal((await (await call("/api/qa", { ids, question: "고령 환자 용량 조절이 필요한가?", source_ids: [] })).json()).level, "red");

  const before = llmCalls;
  const red = await (await call("/api/qa", { ids, question: "노바스크가 경쟁품보다 더 효과적인가?", source_ids: [] })).json();
  assert.equal(red.level, "red");
  assert.equal(llmCalls, before);
});

test("literature-only answer is Yellow", async () => {
  llm.qa = { answerable: true, claims: [{ text: "혈압 감소", source_ids: ["PMID:12345678"] }],
    citations: [{ source_id: "PMID:12345678", quote: "Amlodipine lowered blood pressure in older adults.", supports: "direct" }] };
  const y = await (await call("/api/qa", { ids: { disease: "htn", module: "clinical" }, question: "혈압 감소 근거는?", source_ids: ["PMID:12345678"] })).json();
  assert.equal(y.level, "yellow");
});

test("price module: HIRA XML is parsed, filtered to the product, and a quote from it is Green", async () => {
  llm.briefing = { news: [], evidence: [], questions: [], script: [] };
  const b = await (await call("/api/briefing", { product: "lipitor", module: "price" })).json();
  const price = b.sources.find((x) => x.source === "심평원 약가기준정보");
  assert.equal(price.state, "live");
  const id = b.evidence_ids.find((i) => i.startsWith("PUB:hira_price:"));
  assert.ok(id);

  const ids = { product: "lipitor", module: "price" };
  llm.qa = { answerable: true, claims: [{ text: "상한금액 확인", source_ids: [id] }],
    citations: [{ source_id: id, quote: "itmNm: 리피토정10밀리그램 / mxCprc: 700", supports: "direct" }] };
  assert.equal((await (await call("/api/qa", { ids, question: "리피토 상한금액은?" })).json()).level, "green");
  // 리피토플러스 rows are excluded from 리피토 evidence
  llm.qa = { ...llm.qa, citations: [{ source_id: id, quote: "itmNm: 리피토플러스정10/10밀리그램 / mxCprc: 900", supports: "direct" }] };
  assert.equal((await (await call("/api/qa", { ids, question: "리피토 상한금액은?" })).json()).level, "red");
});

test("safety module: ingredient-level safety letter is used but stays Yellow; unapproved API is reported, not fatal", async () => {
  llm.briefing = { news: [], evidence: [], questions: [], script: [] };
  const b = await (await call("/api/briefing", { product: "norvasc", module: "safety" })).json();
  assert.equal(b.sources.find((x) => x.source === "식약처 의약품안전성서한").count, 1);
  const id = b.evidence_ids.find((i) => i.startsWith("PUB:mfds_letter:"));
  llm.qa = { answerable: true, claims: [{ text: "주의사항 변경 안내", source_ids: [id] }],
    citations: [{ source_id: id, quote: "암로디핀 함유 제제 사용상의 주의사항 변경 안내", supports: "direct" }] };
  const y = await (await call("/api/qa", { ids: { product: "norvasc", module: "safety" }, question: "최근 안전성 서한이 있나?" })).json();
  assert.equal(y.level, "yellow");
  assert.match(y.citations[0].scope, /성분 기준/);

  const c = await call("/api/briefing", { product: "norvasc", module: "clinical" });
  const trial = (await c.json()).sources.find((x) => x.source.includes("임상시험"));
  assert.equal(c.status, 200);
  assert.equal(trial.state, "error");
  assert.match(trial.message, /SERVICE_KEY_IS_NOT_REGISTERED/);
});

test("connection check lists every data.go.kr API separately and never leaks keys", async () => {
  const r = await call("/api/check");
  const text = await r.text(), rows = JSON.parse(text).rows;
  assert.ok(!text.includes("SECRET"));
  for (const id of ["15054445", "15021027", "15056780", "15059182", "15098095", "15057382", "15090589"]) assert.ok(rows.some((x) => x.name.includes(id)), id);
  assert.equal(rows.filter((x) => x.name.includes("15059486")).length, 8);
  assert.equal(rows.find((x) => x.name.includes("15090589")).ok, false);
});

test("news: card shows 3 newest whitelisted articles without Claude; list holds up to 10", async () => {
  const e2 = { ...env, NAVER_CLIENT_ID: "id", NAVER_CLIENT_SECRET: "sec" };
  llm.briefing = { news: [], evidence: [], questions: [], script: [] };
  const r = await worker.fetch(new Request("https://w.example/api/briefing", { method: "POST",
    body: JSON.stringify({ product: "norvasc", module: "all" }),
    headers: { "Content-Type": "application/json", "X-Access-Code": env.ACCESS_CODE, Origin: new URL(PAGES).origin } }), e2);
  const b = await r.json();
  assert.equal(r.status, 200);
  assert.equal(b.news.filter((n) => n.meta.kind === "news").length, 3);
  assert.equal(b.news.find((n) => n.meta.kind === "news").meta.title, "노바스크 기사 1");
  assert.equal(b.news_list.length, 10);
  assert.ok(b.news_list.every((n) => n.url.includes("dailypharm.com")));
  assert.equal(new Set(b.news_list.map((n) => n.url)).size, 10);
});

test("a truncated Claude reply is reported as a length problem", async () => {
  llm.briefing = { news: [], evidence: [], questions: [], script: [] }; llm.stop = "max_tokens";
  const b = await (await call("/api/briefing", { product: "norvasc", module: "safety" })).json();
  llm.stop = "end_turn";
  assert.match(b.llm_error, /max_tokens/);
});

test("price table: current rows only, cost = price × tablets/day × days, no copay", async () => {
  llm.briefing = { news: [], evidence: [], questions: [], script: [] };
  const b = await (await call("/api/briefing", { product: "lipitor", module: "price" })).json();
  assert.equal(b.price_table.length, 1); // 리피토플러스·삭제 행 제외
  const r = b.price_table[0];
  assert.equal(r.price, 700); assert.equal(r.since, "2025-01-01");
  assert.deepEqual(r.costs[1].days[2], { days: 90, drug: 126000 });
  assert.ok(b.price_note.includes("본인부담금이 아닙니다"));
});
