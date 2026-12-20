# MR Note Enhancement PoC — AI Briefing Card (TTS) & Evidence-Based Q&A

공개 의료·의약품 정보만 사용하는 **독립 MR 준비 도구** 프로토타입입니다.
화면은 **GitHub Pages**(공개 URL)에서, API 키가 필요한 처리는 **Cloudflare Worker**에서 실행합니다.

```
[팀원 브라우저] ──▶ GitHub Pages (화면: index.html·app.js — 키 없음, 공개)
       │ 접근 코드
       ▼
  Cloudflare Worker (worker/worker.js — 모든 API 키를 암호화된 Secret으로 보관)
       ├─ data.go.kr 공공 API 9종 (식약처 7·심평원 2)   ├─ PubMed · ClinicalTrials.gov
       ├─ Claude API (요약·Q&A)             └─ Google TTS (음성) · 네이버 뉴스(선택)
```

**왜 이렇게 나누나요?** GitHub Pages는 정적 파일만 올리는 곳이라, 저장소에 넣은 값은 누구나 볼 수 있습니다.
그래서 키는 Worker에만 두고, 화면은 Worker 주소만 압니다. 저장소를 Public으로 올려도 키는 노출되지 않습니다.

---

## 0. 무엇을 어디에 넣나요 (한눈에)

| 넣는 곳 | 넣는 값 | 공개 여부 |
| --- | --- | --- |
| GitHub 저장소 `config.js` | Cloudflare Worker 주소(`WORKER_URL`) **하나만** | 공개 (키 아님) |
| GitHub 저장소 `data/news_snapshot.json` | 직접 확인한 최근 소식 목록(선택) | 공개 |
| Cloudflare → Worker → Settings → Variables and Secrets | **모든 API 키**와 팀 접근 코드 | 비공개(암호화) |

> **절대 금지:** API 키를 `config.js`, `app.js`, README, 커밋 메시지 등 저장소 어디에도 넣지 마세요.
> 실수로 올렸다면 커밋을 지우는 것으로는 부족합니다. **해당 키를 즉시 폐기하고 새로 발급**하세요.

---

## 1단계 · GitHub 저장소 만들기

1. https://github.com 에 가입·로그인합니다.
2. 오른쪽 위 **+** → **New repository**를 누릅니다.
3. Repository name은 `mr-note-briefing`, 공개 범위는 **Public**으로 합니다.
   GitHub 무료 계정에서 Pages는 Public 저장소만 지원합니다.
4. "Add a README file"은 **체크하지 않고** **Create repository**를 누릅니다.

## 2단계 · 파일 올리기

1. 받은 zip 파일을 풉니다. 아래 파일과 폴더가 보여야 합니다.
   ```
   index.html  styles.css  app.js  config.js  README.md
   data/news_snapshot.json   worker/worker.js   tests/worker.test.mjs
   ```
2. 새 저장소 화면의 **"uploading an existing file"** 링크를 누릅니다. 저장소가 이미 있다면 **Add file → Upload files**를 누릅니다.
3. 위 **파일과 폴더를 모두 선택해 드래그**합니다. 폴더 자체가 아니라 그 안의 내용을 끌어다 놓아야 `index.html`이 저장소 맨 위에 놓입니다.
4. 아래 **Commit changes**를 누릅니다.

## 3단계 · GitHub Pages 켜기 (URL 만들기)

1. 저장소의 **Settings → Pages**로 갑니다.
2. **Build and deployment → Source**에서 **Deploy from a branch**를 고릅니다.
3. Branch는 **main**, 폴더는 **/(root)**로 하고 **Save**를 누릅니다.
4. 1~2분 뒤 같은 화면 위쪽에 주소가 나타납니다.
   **`https://<GitHub 아이디>.github.io/mr-note-briefing/`** ← 팀에 공유할 URL입니다.
   이 단계에서는 "API 주소가 비어 있습니다" 안내가 보이는 것이 정상입니다.

## 4단계 · Cloudflare Worker 만들기 (키 보관소)

무료 플랜은 하루 10만 요청, 요청당 CPU 10ms가 한도입니다(대기 시간은 포함되지 않음).

1. https://dash.cloudflare.com 에 가입하고 이메일 인증을 마칩니다.
2. 왼쪽 메뉴 **Workers & Pages → Create application**을 누르고 **Hello World** 템플릿으로 Worker를 만듭니다.
   이름은 `mr-note-api`로 하고 **Deploy**를 누릅니다.
3. 배포가 끝나면 **Edit code**를 누릅니다. 편집기의 기존 코드를 **모두 지우고**, 저장소의 `worker/worker.js` 내용을 **전부 복사해 붙여 넣은 뒤** **Deploy**를 누릅니다.
4. Worker 주소를 복사해 둡니다: **`https://mr-note-api.<계정 서브도메인>.workers.dev`**
   첫 Worker를 만들 때 서브도메인 이름을 정하라는 화면이 나올 수 있습니다.

Cloudflare 화면 개편에 따라 버튼 이름이 조금 다를 수 있습니다. 핵심은 "Worker 생성 → 코드 붙여넣기 → Deploy"입니다.

## 5단계 · 키 입력 (Cloudflare Variables and Secrets)

**Workers & Pages → mr-note-api → Settings → Variables and Secrets → Add**에서 하나씩 추가하고, 마지막에 **Deploy**를 누릅니다.
키 값은 **Type = Secret**으로 넣습니다. Secret은 저장한 뒤 화면에서도 다시 보이지 않습니다.

| 이름 (정확히 이대로) | Type | 값 | 필수 |
| --- | --- | --- | --- |
| `PAGES_URL` | Text | 3단계 주소. 예: `https://hong.github.io/mr-note-briefing` | **필수** |
| `ACCESS_CODE` | **Secret** | 팀 접근 코드. 12자 이상, 추측하기 어렵게 직접 정함 | **필수** |
| `ANTHROPIC_API_KEY` | **Secret** | Claude API 키 `sk-ant-…` (부록 A-1) | **필수** |
| `DATA_GO_KR_SERVICE_KEY` | **Secret** | 공공데이터포털 일반 인증키(Decoding) (부록 A-2) | **필수 (Green 근거)** |
| `GOOGLE_TTS_API_KEY` | **Secret** | Google Cloud TTS 키 (부록 A-3) | 권장 |
| `ANTHROPIC_MODEL` | Text | 기본 `claude-sonnet-5-5`. 비용을 줄이려면 `claude-haiku-5-5` | 선택 |
| `TTS_PROVIDER` | Text | `google`(기본) · `hf`(무료 Hugging Face 음성, 부록 A-3b) · `openai` · `browser`(키 없이 기기 음성) | 선택 |
| `HF_TTS_URL` | Text | `TTS_PROVIDER=hf`일 때 Space 주소. 예: `https://아이디-mr-note-tts.hf.space` | 선택 |
| `HF_TTS_SECRET` | **Secret** | `TTS_PROVIDER=hf`일 때 Space의 `TTS_SECRET`과 같은 값 | 선택 |
| `GOOGLE_TTS_VOICE` | Text | 기본 `ko-KR-Neural2-A` | 선택 |
| `NCBI_API_KEY` | **Secret** | PubMed 키 (부록 A-4) | 선택 |
| `NCBI_EMAIL` | Text | 본인 이메일 | 선택 |
| `NAVER_CLIENT_ID` | Text | 네이버 Client ID (부록 A-5) | 선택 |
| `NAVER_CLIENT_SECRET` | **Secret** | 네이버 Client Secret | 선택 |
| `OPENAI_API_KEY` | **Secret** | `TTS_PROVIDER=openai`일 때만 | 선택 |
| `MFDS_PERMIT_DETAIL_OP`, `HIRA_PRICE_OP` 등 | Text | data.go.kr 주소·오퍼레이션 이름이 기본값과 다를 때만 (부록 A-2의 표, 7단계) | 선택 |

- `PAGES_URL`은 CORS 허용 주소로도 쓰입니다. 이 주소가 아닌 다른 사이트에서는 브라우저로 이 Worker를 호출할 수 없습니다.
- `ACCESS_CODE`가 비어 있으면 Worker는 모든 요청을 거부합니다(안전한 기본값).

## 6단계 · 화면에 Worker 주소 연결

1. GitHub 저장소에서 `config.js`를 열고 연필(✏️) 아이콘을 누릅니다.
2. 따옴표 안에 4단계의 Worker 주소를 넣습니다.
   ```js
   window.MRNOTE_CONFIG = {
     WORKER_URL: "https://mr-note-api.hong.workers.dev",
   };
   ```
3. **Commit changes**를 누르고 1~2분 기다립니다.

## 7단계 · 접속과 연결 점검

1. 3단계 URL을 열고 **팀 접근 코드**를 입력합니다. 코드는 이 탭을 닫으면 지워집니다.
2. 화면 맨 아래의 **연결 점검**을 누릅니다. 항목마다 `OK` 또는 `확인 필요`와 원인이 표시됩니다.
   data.go.kr API는 **API마다 한 줄씩**(이름 옆 괄호가 data.go.kr 번호) 표시되므로, 활용신청을 하나씩 늘려 가며 확인할 수 있습니다.
   - `SERVICE_KEY_IS_NOT_REGISTERED … 활용신청 승인 전` → 그 API의 활용신청을 아직 안 했거나 승인·반영 대기 중입니다. 승인 전인 API는 건너뛰고 나머지로 브리핑을 만듭니다.
   - `호출 정상 · 결과 0건` → 연결은 정상입니다. 점검용 제품(노바스크)에 해당 자료가 없을 뿐입니다.
   - `HTTP 404`, `NO_OPENAPI_SERVICE_ERROR` → 오퍼레이션 이름이 다릅니다. 아래 3번처럼 고칩니다.
3. **오퍼레이션 이름 고치기**: data.go.kr API 상세 페이지 → 상세기능에서 "요청주소"를 확인합니다.
   예: `https://apis.data.go.kr/1471000/DrugPrdtPrmsnInfoService08/getDrugPrdtPrmsnDtlInq08`
   마지막 `/` 앞이 `…_BASE`, 마지막 부분이 `…_OP`입니다. 변수 이름은 부록 A-2 표의 "이름 바꾸는 변수" 칸에 있습니다. 5단계처럼 Text 변수로 추가하고 Deploy합니다.

## 8단계 · 팀에 공유

- **URL**과 **접근 코드**는 다른 채널로 따로 전달하세요(예: URL은 메일, 코드는 메신저).
- 코드를 바꾸려면 Cloudflare에서 `ACCESS_CODE` 값을 수정하고 Deploy합니다. 기존 코드는 즉시 무효가 됩니다.
- 화면을 고치면 GitHub에 다시 올리고, Worker 코드를 고치면 Cloudflare 편집기에 다시 붙여 넣고 Deploy합니다.

---

## 부록 A · API 키 받는 곳

### A-1. Claude API → `ANTHROPIC_API_KEY`

Claude Pro 구독에는 API 사용량이 포함되지 않습니다. API는 별도 계정에서 결제합니다.

1. https://console.anthropic.com 에 가입·로그인합니다.
2. **Billing**에서 결제 수단을 등록하거나 크레딧을 충전합니다.
3. **Limits**에서 월 사용 한도를 정합니다(예: $20). 접근 코드를 아는 사람은 이 크레딧을 쓸 수 있으므로 꼭 설정하세요.
4. **API Keys → Create Key**를 누르고 `sk-ant-…` 값을 복사합니다. 창을 닫으면 다시 볼 수 없습니다.
5. Cloudflare Secret `ANTHROPIC_API_KEY`에 붙여 넣습니다.

### A-2. 공공데이터포털 인증키 → `DATA_GO_KR_SERVICE_KEY`

**키는 하나, 활용신청은 API마다 따로**입니다. 처음 발급받은 일반 인증키(Decoding) 하나를 Cloudflare Secret `DATA_GO_KR_SERVICE_KEY`에 한 번만 넣으면, 이후 활용신청이 승인되는 API는 **코드·설정 변경 없이** 자동으로 쓰입니다.

1. https://www.data.go.kr 에 가입·로그인합니다.
2. 아래 표의 API 페이지를 열고 **활용신청**을 누릅니다(활용목적 예: "사내 MR 학술 준비 도구 PoC, 공개 데이터 조회"). 모두 무료입니다.
3. **마이페이지 → 데이터활용 → Open API → 활용신청 현황**에서 서비스를 열고 **일반 인증키(Decoding)**를 복사합니다. 모든 API에서 같은 키입니다.
4. Cloudflare Secret `DATA_GO_KR_SERVICE_KEY`에 붙여 넣고 Deploy합니다(처음 한 번만).
5. API를 하나 승인받을 때마다 화면의 **연결 점검**에서 그 줄이 `OK`로 바뀌는지 봅니다. 승인 직후에는 `SERVICE_KEY_IS_NOT_REGISTERED`가 잠시 나올 수 있습니다.

| # | API (data.go.kr 번호 · 링크) | 사용 목적 | 쓰는 모듈 유형 | 검색 기준 | Q&A 등급 | 이름 바꾸는 변수 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 식약처 의약품 제품 허가정보 ([15095677](https://www.data.go.kr/data/15095677/openapi.do)) **필수** | 효능·효과/용법·용량/주의사항 원문. 제품-질환 허가 확인 | 전체 | 제품명 | Green 가능 | `MFDS_PERMIT_BASE`, `MFDS_PERMIT_DETAIL_OP` |
| 2 | 식약처 DUR 품목정보 ([15059486](https://www.data.go.kr/data/15059486/openapi.do)) **필수** | 병용금기·노인주의·용량주의·임부금기·특정연령대금기·투여기간주의·효능군중복주의 | 안전성, 병용요법, 모든 Q&A | 제품명 | Green 가능 | `MFDS_DUR_BASE`, `MFDS_DUR_COMBO_OP` · `_ELDERLY_OP` · `_DOSE_OP` · `_PREGNANCY_OP` · `_AGE_OP` · `_PERIOD_OP` · `_DUPLICATE_OP` |
| 3 | 심평원 약가기준정보조회서비스 ([15054445](https://www.data.go.kr/data/15054445/openapi.do)) | 상한금액·급여구분·적용시작일·규격 (약가 마스터 대체) | 약가인하 | 제품명 | Green 가능 | `HIRA_PRICE_BASE`, `HIRA_PRICE_OP` |
| 4 | 심평원 의약품성분약효정보조회서비스 ([15021027](https://www.data.go.kr/data/15021027/openapi.do)) | 주성분코드·약효분류·제형·함량·투여경로 | 질환정보, 효과, 병용요법, 가이드라인, 약가인하, 조기치료 | 영문 성분명 | Yellow | `HIRA_CLASS_BASE`, `HIRA_CLASS_OP` |
| 5 | 식약처 DUR 성분정보 ([15056780](https://www.data.go.kr/data/15056780/openapi.do)) | 성분 단위 병용금기 | 안전성, 병용요법 | 한글 성분명 | Yellow | `DUR_INGR_BASE`, `DUR_INGR_OP` |
| 6 | 식약처 의약품안전성서한 ([15059182](https://www.data.go.kr/data/15059182/openapi.do)) | 식약처 안전성 서한(최근 소식 칸에도 표시) | 안전성 | 한글 성분명(제목) | Yellow | `MFDS_LETTER_BASE`, `MFDS_LETTER_OP` |
| 7 | 식약처 성분별 1일 최대투여량 ([15098095](https://www.data.go.kr/data/15098095/openapi.do)) | 성분·제형별 1일 최대투여량 | 질환정보, 안전성, 가이드라인 | 한글 성분명 | Yellow | `MFDS_MAXDOSE_BASE`, `MFDS_MAXDOSE_OP` |
| 8 | 식약처 의약품 재평가 정보 ([15057382](https://www.data.go.kr/data/15057382/openapi.do)) | 재평가 대상 연도·처리일자 | 안전성 | 제품명 | Green 가능 | `MFDS_REVAL_BASE`, `MFDS_REVAL_OP` |
| 9 | 식약처 의약품 임상시험 계획 상세정보 ([15090589](https://www.data.go.kr/data/15090589/openapi.do)) | 국내 승인 임상시험 계획(신규 근거 칸에 표시) | 임상 데이터, 효과, 병용요법, 조기치료 | 한글 성분명 | Yellow | `MFDS_TRIAL_BASE`, `MFDS_TRIAL_OP` |

- **신청 순서 권장:** 1·2 → 3·4(약가·약효) → 6·7(안전성) → 9(임상) → 5·8.
- **Q&A 등급:** 제품명으로 찾은 공식 자료(1·2·3·8)만 Green이 될 수 있습니다. 성분명으로 찾은 자료(4~7, 9)는 "성분 기준 · 제품 허가사항 아님" 표시와 함께 Yellow입니다.
- **원문 링크:** 3~9번은 기록별 주소가 없어 data.go.kr의 해당 API 페이지로 연결합니다.
- **확인 완료:** 1번 상세 오퍼레이션은 `getDrugPrdtPrmsnDtlInq08`, 2번 DUR 품목 8개 항목(병용금기·노인주의·용량주의·임부금기·특정연령대금기·투여기간주의·효능군중복·서방정분할주의)은 모두 `…List03`으로 활용신청 상세기능정보 화면과 일치합니다. 3~9번의 기본 주소·오퍼레이션은 data.go.kr 페이지의 요청주소에서 확인했습니다. 3·6·8·9번의 응답 항목 영문 이름은 공개 페이지에 없어, 화면에는 API가 돌려준 항목 이름이 그대로 보일 수 있습니다.

### A-3. Google Cloud Text-to-Speech → `GOOGLE_TTS_API_KEY`

1. https://console.cloud.google.com 에서 프로젝트를 만들고 **결제 계정을 연결**합니다. 무료 구간이라도 결제 계정 연결이 필요합니다.
2. **API 및 서비스 → 라이브러리**에서 "Cloud Text-to-Speech API"를 **사용 설정**합니다.
3. **사용자 인증 정보 → 사용자 인증 정보 만들기 → API 키**를 누릅니다.
4. 키의 **API 제한**은 "Cloud Text-to-Speech API"만 허용합니다. **애플리케이션 제한은 "없음"**으로 둡니다. Worker가 서버에서 호출하므로 웹사이트 제한을 걸면 동작하지 않습니다.
5. Cloudflare Secret `GOOGLE_TTS_API_KEY`에 붙여 넣습니다. 키가 없으면 브라우저 기기 음성으로 자동 전환됩니다.

### A-3b. 무료 음성: Hugging Face Space + MeloTTS-Korean → `TTS_PROVIDER=hf`

Google TTS 대신 쓰는 무료 방법입니다. 모델은 [myshell-ai/MeloTTS-Korean](https://huggingface.co/myshell-ai/MeloTTS-Korean)(MIT 라이선스, 상업적 사용 가능)이고, Hugging Face의 무료 CPU Space에서 돌립니다.

1. https://huggingface.co 에 가입합니다. **New → Space**를 누르고 이름(예: `mr-note-tts`), SDK **Docker → Blank**, 하드웨어 **CPU basic (Free)**, 공개 범위 **Public**으로 만듭니다.
2. Space의 **Files → Add file → Upload files**로 이 저장소 `hf-tts-space/` 폴더의 `Dockerfile`, `app.py`, `README.md` 3개를 올립니다(Space의 README를 덮어씀).
3. Space **Settings → Variables and secrets → New secret**: 이름 `TTS_SECRET`, 값은 직접 정한 긴 문자열.
4. 빌드가 끝나 **Running**이 되면(첫 빌드 10~20분) 주소는 `https://<HF아이디>-mr-note-tts.hf.space` 형식입니다. 브라우저로 열어 `{"ok":true,...}`가 보이면 정상입니다.
5. Cloudflare에 `TTS_PROVIDER`=`hf`, `HF_TTS_URL`=Space 주소(Text), `HF_TTS_SECRET`=3번 값(**Secret**)을 넣고 Deploy합니다.

- 무료 Space는 **48시간 동안 호출이 없으면 잠듭니다**. 깨어나는 데 몇 분 걸려 그 사이 첫 요청은 브라우저 음성으로 대체될 수 있습니다. 같은 문장은 Worker가 7일 캐시합니다.
- 음성 1개(6~10문장) 생성에 CPU로 수십 초가 걸릴 수 있습니다.
- Space 코드는 공개되지만 `TTS_SECRET`이 없으면 호출할 수 없습니다.

### A-4. PubMed (선택) → `NCBI_API_KEY`

키가 없어도 동작합니다. https://account.ncbi.nlm.nih.gov → Account Settings → **API Key Management → Create**.

### A-5. 네이버 뉴스 검색 API (선택, 최근 소식 실시간) → `NAVER_CLIENT_ID` / `NAVER_CLIENT_SECRET`

네이버 검색 API는 개발자센터(developers.naver.com)가 아니라 **네이버 클라우드 플랫폼의 NAVER API HUB**에서 신청합니다. 개발자센터에서 받은 키는 쓸 수 없습니다.

1. https://www.ncloud.com 에 가입·로그인하고 콘솔로 갑니다.
2. **Menu → All Services → Application Services → NAVER API HUB → Subscription**에서 **서비스 이용 신청**을 합니다(약관 동의).
3. **Application → Application 등록**을 누르고 API 선택 화면에서 **NAVER 검색 → 뉴스**를 고른 뒤 **다음**을 누릅니다. API 카드의 **요금 안내**를 꼭 확인하세요.
4. Application 이름은 영문·숫자·하이픈 20자 이내입니다(예: `mr-note-news`). **완료**를 누릅니다.
5. Application 목록에서 **인증 정보**를 눌러 Client ID → `NAVER_CLIENT_ID`(Text), Client Secret → `NAVER_CLIENT_SECRET`(**Secret**)에 넣고 Deploy합니다.
6. 화면의 **연결 점검**에서 "네이버 뉴스" 줄이 `OK`인지 확인합니다.

결과는 `worker.js`의 `WHITELIST`(식약처·심평원·복지부·주요 의약 전문지)만 표시합니다. 제품을 고르면 **제품명**과 **성분명**(예: 노바스크, 암로디핀) 두 검색어로 찾아 합칩니다. 키가 없으면 `news_snapshot.json`만 사용합니다.

- **최근 소식 카드**: 최신 3건을 항상 보여 줍니다. Claude 요약이 있으면 그 문장을, 없으면 기사 요약문(`기사 요약문` 칩)을 씁니다.
- **뉴스 모음**: 카드 아래 "뉴스 모음 보기"를 펼치면 최근 90일 안의 기사를 최신순으로 최대 10건 보여 줍니다. 건수는 `worker.js`의 `NEWS_TOP`, `NEWS_LIST`로 바꿉니다.

---

## 모듈 유형별 사용 API

번호는 부록 A-2 표의 번호입니다. 모든 모듈에서 1번 허가정보 효능·효과를 함께 조회합니다(제품-질환 허가 확인용).

| 모듈 유형 | 허가정보(1) 섹션 | DUR 품목(2) | 그 밖의 data.go.kr | PubMed | ClinicalTrials.gov | 뉴스 검색어 |
| --- | --- | --- | --- | --- | --- | --- |
| **전체** | 효능·효과·용법·주의사항 | 7개 전부 | 3~9 전부 | RCT·메타분석·리뷰·가이드라인 | ○ | 제품·질환명 |
| 질환정보 | 효능·효과 | – | 4 약효분류, 7 최대투여량 | 리뷰 | – | 제품·질환명 |
| 임상 데이터 | 효능·효과 | – | 9 국내 임상시험 | RCT·메타분석 | ○ | + 임상 |
| 안전성 | 효능·효과·용법·주의사항 | 병용·노인·용량·임부·연령·투여기간 | 5 성분 병용금기, 6 안전성서한, 7 최대투여량, 8 재평가 | 안전성 | – | + 안전성 |
| 효과 | 효능·효과·용법 | – | 9 국내 임상시험, 4 약효분류 | 효과·RCT | ○ | 제품·질환명 |
| 병용요법 | 효능·효과·용법·주의사항 | 병용·효능군중복·용량 | 5 성분 병용금기, 9 국내 임상시험, 4 약효분류 | 병용요법 | ○ | + 병용 |
| 가이드라인 | 효능·효과 | – | 4 약효분류, 7 최대투여량 | 가이드라인 | – | + 진료지침 |
| 약가인하 | 효능·효과 | – | **3 약가기준(상한금액·급여구분)**, 4 약효분류 | – | – | + 약가 |
| 조기치료 | 효능·효과 | – | 9 국내 임상시험, 4 약효분류 | 조기치료 | – | 제품·질환명 |

근거 기반 Q&A는 선택한 모듈의 자료에 더해 허가정보 3개 섹션과 DUR(노인·병용·용량)을 다시 조회합니다. 질문에 연결된 논문·임상시험은 ID로 다시 받아옵니다.
외부 호출은 요청 1건당 최대 34회(모든 공공 API가 실패해 재시도하는 최악의 경우)로, Cloudflare 무료 플랜 한도 50회 안에 들어갑니다.

### 넣지 않은 API와 이유

| 요청·검토한 자료 | 결정 | 이유 |
| --- | --- | --- |
| 심평원 약가마스터 ([15067462](https://www.data.go.kr/data/15067462/fileData.do) 의약품표준코드 · [15067461](https://www.data.go.kr/data/15067461/fileData.do) 의약품주성분) | 제외(대체) | API가 아닌 **분기별 CSV 파일**입니다. 같은 목적(상한금액·주성분)을 3·4번 API가 실시간으로 제공합니다 |
| 식약처 식품의약품안전평가원 OECD시험가이드라인 ([15117364](https://www.data.go.kr/data/15117364/openapi.do)) | 제외 | 피부감작성·안자극·유전독성 등 **비임상(동물대체) 시험법 목록**입니다. 제품·질환별 MR 브리핑 근거가 되지 않습니다 |
| 식약처 의약품 행정처분 정보 ([15058457](https://www.data.go.kr/data/15058457/openapi.do)) | 제외 | 업체 위반 처분 정보로, 경쟁사 비방 자료로 오용될 수 있습니다 |
| 심평원 의약품사용정보조회서비스 ([15047819](https://www.data.go.kr/data/15047819/openapi.do)) | 제외 | 지역·ATC별 처방·조제 통계로, 요청서의 "처방 데이터 제외" 원칙에 해당합니다 |
| 식약처 e약은요 ([15075057](https://www.data.go.kr/data/15075057/openapi.do)) | 제외 | 일반의약품만 제공합니다. 대상 7개 제품은 모두 전문의약품입니다 |


## 약가 정보 표 (약가인하 · 전체 모듈)

제품을 고르고 모듈을 **약가인하**로 두면 "신규 근거" 자리에, **전체**로 두면 별도 카드로 약가 표가 나옵니다.

- 출처: 심평원 약가목록조회(`getDgamtList`, data.go.kr 15054445)의 **현재 적용 행**만(급여구분 `삭제`·상한금액 0 제외). 함량(품목)별로 한 줄씩.
- 표시: 상한금액/규격, 급여구분, 적용 시작일, 전문/일반, 대체가능 구분, 보험코드.
- 계산(코드가 함, Claude 미사용): 상한금액 × 1일 1·2·3정 × 30·60·90일. 규격이 1정(캡슐) 단위일 때만 계산합니다.
- 표시하는 금액은 **약값(상한금액 기준)**뿐이며 조제료와 **환자 본인부담금은 계산하지 않습니다**(환자 조건·처방 기관에 따라 달라 정확한 값을 낼 수 없음).
- 2·3정 줄에는 "허가 용량 확인" 표시가 붙습니다. 허가 용법·용량 밖의 복용량을 안내하는 용도로 쓰면 안 됩니다.
- 약가 **인하 이력**과 **급여율(선별급여 본인부담률)**은 이 API 응답에 없어 표시하지 않습니다.
- 계산값은 `worker.js`의 `PRICE_PER_DAY`, `PRICE_DAYS`로 바꿉니다.

## 최근 소식 사전 저장분 (`news_snapshot.json` 또는 `data/news_snapshot.json`)

공식 공지나 신뢰 매체 기사 중 시연에 쓸 항목을 **직접 확인한 뒤** 추가합니다. 본문은 넣지 말고 제목·링크·직접 쓴 요약만 넣습니다.

```json
[
  {
    "title": "기사·공지 제목 (원문 그대로)",
    "url": "https://www.mfds.go.kr/...",
    "published": "2026-12-15",
    "source": "식품의약품안전처",
    "summary": "직접 확인한 1~2문장 요약",
    "info_type": "안전성 정보",
    "tags": { "products": ["vascepa"], "diseases": ["htg"], "modules": ["combo"] }
  }
]
```

태그 ID — 제품: `lipitor` `lipitor_plus` `norvasc` `caduet` `lyrica` `celebrex` `vascepa` · 모듈: `info` `clinical` `safety` `efficacy` `combo` `guideline` `price` `early`.
비워 둔 태그 축은 "모두 해당"으로 처리합니다. 최근 7일 → 30일 → 90일 순으로 찾습니다.

## 근거 처리 원칙 (환각 방지)

| 단계 | 담당 | 내용 |
| --- | --- | --- |
| 검색 | Worker 코드 | 공공 API·PubMed·CT.gov·뉴스를 먼저 조회해 `source_id`를 붙임 |
| URL | Worker 코드 | nedrug·PubMed·CT.gov 주소를 ID로 조립. AI가 만든 URL은 쓰지 않음 |
| 작성 | Claude | 근거를 "신뢰할 수 없는 데이터"로 받고, 정해진 JSON 형식으로만 응답 |
| 검증 | Worker 코드 | 없는 `source_id`, 검색되지 않은 PMID·NCT·URL이 들어간 문장은 삭제 |
| 인용 | Worker 코드 | Q&A 인용문이 원문에 글자 그대로 있어야 인정 |
| 분류 | Worker 코드 | Green = 제품명으로 찾은 공식 자료(허가정보·DUR 품목·약가·재평가) 원문 인용이 검증됨 · Yellow = 성분 기준 공공 자료, 논문·임상시험 · Red = 허가 외·우월성 비교 질문 또는 검증된 근거 없음 |

검증 규칙 테스트(선택, Node.js 18 이상): `node --test worker.test.mjs` (모든 파일을 저장소 맨 위에 두는 구조 기준)

## 알아 둘 제약

| 항목 | 내용 |
| --- | --- |
| 공개 범위 | 화면 URL과 코드는 누구나 볼 수 있습니다. 데이터는 접근 코드가 있어야 조회됩니다. 사외 공유 전 IT·Compliance 확인이 필요합니다 |
| 캐시 | Cloudflare Cache API는 사용자 도메인(custom domain)에서만 확실히 동작합니다. workers.dev에서는 매 요청 실시간 조회에 가깝습니다 |
| CPU 한도 | 무료 플랜은 요청당 CPU 10ms입니다. "Error 1102"가 나오면 유료 플랜을 검토하세요 |
| data.go.kr 접속 | Worker는 Cloudflare 서버에서 호출합니다. data.go.kr이 해외·클라우드 IP를 막는지는 **확인 필요**입니다. 연결 점검에서만 시간 초과가 나면 이 경우를 의심하세요 |
| 오퍼레이션 이름 | DUR 품목의 임부·연령·투여기간·효능군중복 오퍼레이션 이름은 **확인 필요**입니다(7단계에서 맞춤) |
| 검색어 일치 | 심평원 일반명은 영문, 식약처는 한글 성분명(예: `세레콕시브`, `이코사펜트산에틸`)으로 찾습니다. 기관 표기와 다르면 결과가 0건일 수 있습니다(`worker/worker.js`의 `PRODUCTS`에서 수정) |

## 문제 해결

| 증상 | 확인할 것 |
| --- | --- |
| "API 주소가 비어 있습니다" | `config.js`의 `WORKER_URL` |
| "API 서버에 연결하지 못했습니다" | Worker 주소 오타, Worker의 `PAGES_URL`이 화면 주소와 같은지(끝 `/` 무관) |
| "허용되지 않은 화면 주소" | `PAGES_URL` 값 |
| "접근 코드가 맞지 않습니다" | `ACCESS_CODE` Secret과 입력값, 변경 후 Deploy 여부 |
| Claude 오류 401 / 404 | 키 복사 누락 / `ANTHROPIC_MODEL` 이름 |
| data.go.kr `SERVICE_KEY_IS_NOT_REGISTERED` | 그 API의 활용신청 여부, 승인 대기, Decoding 키 사용 여부 |
| 브리핑의 "데이터 출처 상태"에 오류가 있음 | 승인 전 API는 건너뛰고 나머지 근거로 작성됩니다. 연결 점검에서 해당 줄 확인 |
| 음성이 브라우저 음성으로 나옴 | `GOOGLE_TTS_API_KEY`, TTS API 사용 설정, 결제 계정, 키의 애플리케이션 제한 "없음" |

Worker 오류는 Cloudflare → mr-note-api → **Logs**에서 볼 수 있습니다. 로그의 키 값은 `***`로 가려집니다.
