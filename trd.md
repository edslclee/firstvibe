# TRD: 내부 운영팀용 커스텀 정형 양식 인식/학습 웹 앱

## 0. 기술 스택 선정 및 근거
- 유형: 웹 앱(브라우저 기반), 사내 온프레미스 배포
- 프론트엔드: Next.js 14 (App Router, React 18)
- 백엔드: Next.js Route Handlers(서버 전용), Node.js 18 LTS
- 인증/DB/스토리지: Supabase Self-Hosted(PostgreSQL, Auth, Storage)
  - 정책: 모든 Supabase 통신은 Next.js 백엔드에서만 수행(프론트엔드 직접 접근 금지)
- OCR 엔진(오픈소스 우선):
  - 1차: Tesseract OCR CLI (kor+eng traineddata)
  - 보조: Poppler(pdftoppm)로 PDF → 이미지 변환
  - 이미지 전처리: OpenCV CLI/라이브러리 또는 Sharp(회전/리사이즈/크롭), 간단 Deskew
- 큐/비동기 처리: BullMQ + Redis
- 파일 미리보기: PDF.js (pdfjs-dist), react-pdf
- 화면 도구: react-konva(영역 드로잉), React Hook Form + Zod(입력 검증), react-chartjs-2(대시보드)
- 로깅/관측: pino(서버 로깅), OpenTelemetry(선택), Healthcheck 엔드포인트
- 테스트: Vitest/RTL(Unit), Playwright(E2E)
- 배포: Docker Compose(Next.js, Worker, Redis, Supabase Self-host 또는 사내 제공 인스턴스 연결)

의존성 사전 설치(온프레미스):
- tesseract-ocr + kor/eng traineddata
- poppler-utils(pdftoppm)
- ImageMagick 또는 Sharp(선택)
- OpenCV(선택; Could로 고도화 시 필수)

---

## 1. 시스템 아키텍처
- 클라이언트(브라우저)
  - 템플릿 에디터(UI): PDF/이미지 렌더링, 드래그 앤 드롭 필드 영역 지정, 필드 속성 편집
  - 검증/보정 UI: 원본 영역 하이라이트, 인라인 편집, 단축키, 타입 검증
  - 대시보드: 정확도/보정률/처리시간 지표, 필터링, 내보내기
- Next.js 백엔드
  - API 계층: 인증, RBAC, 템플릿/문서/추출/라벨링/데이터셋/리포트/감사 로그
  - 스토리지 프록시: 파일 업로드 스트리밍 처리(프론트→Next.js→Supabase Storage)
  - Job Producer: 추출 요청을 BullMQ로 등록, 상태 조회
  - Post-processing: 필드 타입별 정규화·검증
  - 감사 로그 수집
- 워커(Background Worker)
  - Queue Consumer: 추출 작업 수신
  - PDF → 이미지 변환(pdftoppm), 전처리(회전/리사이즈/이진화/간단 Deskew)
  - 템플릿 좌표 정합(스케일/오프셋; Could: 기울기/정합 고도화)
  - OCR 실행(Tesseract psm/ocr_engine_mode 필드별 설정)
  - 결과 저장(원시값/정규화값/신뢰도)
- 데이터 레이어(Supabase)
  - PostgreSQL 스키마 및 인덱스
  - Storage 버킷(templates/documents/crops/exports)
  - Auth(역할 기반), Row-Level Security(서버 경유 전제이나 보수적으로 설정)
- Redis
  - BullMQ 큐 및 상태 관리(지연/재시도/Retry 정책)

성능/지연 경계:
- 단일 문서 추출 최초 표시 1분 이내
- UI 입력 반응 200ms 이내
- 대시보드 조회 3초 이내

---

## 2. 프로젝트 폴더 구조
- /app
  - /(public) 마케팅/로그인 등
  - /dashboard (대시보드 UI)
  - /templates (템플릿 목록/에디터)
  - /documents (업로드/상세/검증)
  - /datasets (데이터셋/라운드)
  - /exports (내보내기 목록)
  - /api (Route Handlers: 서버 전용)
- /components
  - /template-editor (PDF 뷰어, 영역 드로잉, 속성 패널)
  - /document-viewer (하이라이트, 보정 패널)
  - /forms (공통 폼 컴포넌트)
  - /charts (KPI 카드/차트)
- /lib
  - supabase-server-client (서버 전용 클라이언트 팩토리)
  - auth/rbac (RBAC 체크 헬퍼)
  - validation (Zod 스키마)
  - storage (파일 업/다운 헬퍼)
  - audit (감사 로깅 헬퍼)
  - postprocess (필드 타입별 정규화/검증)
  - metrics (집계 쿼리/계산)
- /workers
  - /extraction (BullMQ consumer, OCR 파이프라인)
  - /shared (공통 타입/상수)
- /scripts (마이그레이션/seed/메인터넌스)
- /tests (unit/e2e)
- /config (환경변수 샘플, docker-compose)
- /docs (운영 가이드, 모듈 명세)
- /types (공용 타입 정의)

---

## 3. 데이터 모델 설계(관계형)
- users(id, email, role, status, created_at, last_login_at)
- roles(id, code, name, description)
- audit_logs(id, user_id, action, target_type, target_id, payload_json, ip, created_at)

- templates(id, name, base_width_px, base_height_px, base_dpi, base_format, created_by, created_at, is_active)
- template_versions(id, template_id, version, description, created_at, mapping_strategy, field_count, alignment_hint)
- template_fields(id, template_version_id, name, label, type, required, page_index, bbox_norm_x, bbox_norm_y, bbox_norm_w, bbox_norm_h, regex, min_length, max_length, enum_values_json, hint, priority, created_at)

- documents(id, original_filename, mime, size_bytes, page_count, status, uploaded_by, created_at, template_version_id_nullable, processing_notes)
- document_pages(id, document_id, page_index, width_px, height_px, dpi, image_path, created_at)
- extraction_jobs(id, document_id, template_version_id, status, engine_version, started_at, completed_at, total_ms, error_code_nullable)
- extraction_fields(id, extraction_job_id, template_field_id, page_index, bbox_abs_x, bbox_abs_y, bbox_abs_w, bbox_abs_h, raw_text, normalized_text, confidence, is_valid, validation_errors_json, created_at)

- corrections(id, extraction_field_id, old_value, new_value, corrected_by, corrected_at, reason, validation_passed)
- quality_tags(id, code, label)
- document_quality_tags(document_id, tag_id, created_at)

- datasets(id, name, description, status, goal, created_by, created_at, round_id_nullable)
- dataset_documents(dataset_id, document_id, added_by, added_at)
- rounds(id, name, goal, status, created_by, created_at, baseline_metrics_json, post_metrics_json)

- exports(id, format, filter_json, file_path, created_by, created_at, status)

스토리지 버킷 및 키 규칙:
- templates: templates/{templateId}/base/{filename}
- documents: documents/{documentId}/source/{filename}
- pages: documents/{documentId}/pages/{pageIndex}.png
- crops: documents/{documentId}/jobs/{jobId}/fields/{templateFieldId}.png
- exports: exports/{exportId}/{filename}

인덱스 전략:
- extraction_jobs(document_id), extraction_jobs(template_version_id, started_at)
- extraction_fields(extraction_job_id), extraction_fields(template_field_id)
- templates(name), template_versions(template_id, version)
- documents(created_at, uploaded_by), datasets(status)

---

## 4. 외부 의존성 및 런타임 도구
- Tesseract OCR CLI: kor+eng traineddata 설치
- Poppler(pdftoppm): PDF 페이지별 고정 DPI(예: 300 DPI)로 PNG 변환
- Redis: BullMQ 큐 운영
- OpenCV(선택): deskew/간단 정합(Could 단계)
- Sharp: 크롭/리사이즈/회전
- PDF.js(pdfjs-dist): 클라이언트 렌더링
- react-konva: 좌표 드로잉 UI

운영 제약:
- 도구는 워커 컨테이너에 설치(Next.js 컨테이너 분리)
- 워커는 파일 시스템 캐시를 사용 가능하나, 영속 데이터는 Supabase Storage에만 기록

---

## 5. 주요 모듈 및 인터페이스
- 템플릿 에디터 모듈
  - 입력: 기준 양식 파일(PDF/이미지), 필드 속성
  - 처리: PDF 렌더링, 영역 드로잉, 필드 속성 검증(Zod), 좌표 정규화(0~1)
  - 출력: template/template_version/template_fields 생성
- 문서 업로드 모듈
  - 입력: PDF/이미지(최대 20MB)
  - 처리: 서버 스트리밍 업로드 → Storage → DB 메타 저장
  - 출력: document, document_pages (PDF일 경우 변환 후 생성)
- 추출 실행 모듈
  - 입력: document_id, template_version_id
  - 처리: BullMQ 작업 생성 → 워커 처리
  - 출력: extraction_job, extraction_fields
- 검증/보정 모듈
  - 입력: extraction_fields, 사용자 수정값
  - 처리: 타입/포맷 검증, 저장, 이력(corrections) 기록
  - 출력: 갱신된 extraction_fields, corrections
- 데이터 큐레이션 모듈
  - 입력: 검증 완료 문서 선택, 품질 태그
  - 처리: datasets/rounds 관리
  - 출력: dataset_documents, quality_tags
- 대시보드 모듈
  - 입력: 기간/템플릿/필드 필터
  - 처리: 집계 쿼리(정확도, 보정률, 처리시간)
  - 출력: KPI 카드/차트/CSV
- 접근 제어/감사 모듈
  - 입력: 요청 컨텍스트, 사용자/역할
  - 처리: RBAC 검사, 감사 로그 적재
  - 출력: 허용/거부, audit_logs

---

## 6. API 계약(서버 전용, 예시 요약)
- 인증
  - POST /api/auth/login: {email, password} → {session}
  - GET /api/auth/session → {user, role}
  - POST /api/auth/logout
- 템플릿
  - POST /api/templates: 메타 생성(파일 업로드 사전)
  - POST /api/templates/{id}/upload: 기준 양식 파일 업로드
  - POST /api/templates/{id}/versions: {version, description, base_dims, fields[]} → 생성
  - GET /api/templates, GET /api/templates/{id}, GET /api/templates/{id}/versions
  - PUT /api/template-versions/{versionId}: 필드 수정
  - POST /api/template-versions/{versionId}/validate: 유효성 검사 리포트
- 문서/페이지
  - POST /api/documents/upload: 파일 업로드(서버 스트리밍) → {documentId}
  - GET /api/documents, GET /api/documents/{id}, GET /api/documents/{id}/pages
- 추출
  - POST /api/extractions: {documentId, templateVersionId} → {jobId}
  - GET /api/extractions/{jobId}: 상태/결과
  - PATCH /api/extractions/{jobId}/fields/{extractionFieldId}: 보정 저장
- 큐레이션
  - POST /api/datasets: 생성
  - POST /api/datasets/{id}/add: {documentIds[]}
  - GET /api/datasets, GET /api/rounds
  - POST /api/documents/{id}/quality-tags: {tagCodes[]}
- 대시보드/리포트
  - GET /api/metrics/accuracy?templateVersionId&fieldId&from&to
  - GET /api/metrics/processing-time?...
  - POST /api/exports: {filters, format} → {exportId}
  - GET /api/exports/{exportId}/download
- 감사 로그
  - GET /api/audit?userId&action&from&to

응답 공통 규격:
- 항상 {ok: boolean, data?: any, error?: {code, message, details?}} 형태
- 페이지네이션: {data, page, pageSize, total}

---

## 7. 엔드투엔드 워크플로우
- 템플릿 정의(Must)
  1) 운영 분석가: 기준 양식 업로드(PDF/이미지)
  2) 화면 렌더링 후 필드 영역 드로잉(좌표 정규화), 필드 속성/타입/검증 규칙 입력
  3) 템플릿 버전 저장, 유효성 검사(필수 필드/중복 영역)
- 단일 문서 처리·검증(Must)
  1) 문서 업로드 → PDF면 페이지 이미지 생성
  2) 템플릿 버전 선택 후 추출 요청 → Job 큐 등록
  3) 워커가 OCR 수행 → 결과/신뢰도 저장
  4) UI에서 필드별 값/신뢰도 확인, 편집·저장(유효성 검사)
  5) 최종 결과 확정, CSV/JSON 내보내기
- 데이터 큐레이션(Must)
  1) 검증 완료 문서 선택
  2) 품질 태그 부여, 데이터셋/라운드에 추가
  3) 라운드 상태 관리(준비/진행/완료), 통계 확인
- 대시보드/리포팅(Should)
  1) 템플릿/필드/기간 필터
  2) 정확도/보정률 추세 및 라운드 전후 비교
  3) CSV 내보내기
- 템플릿 적용 보조(Could)
  1) 회전/기울기 간단 보정
  2) 오프셋/스케일 재정합, 재추출

---

## 8. OCR 파이프라인 상세(워커)
- 입력: jobId → documentId, templateVersionId
- 단계
  - 문서 로딩
    - PDF: pdftoppm -r 300으로 PNG 생성 → Storage 업로드
    - 이미지: 필요시 리샘플링(목표 DPI 유사)
  - 전처리
    - 회전(사용자 입력 값/메타), 간단 deskew(선택), 이진화/노이즈 감소
    - 성능 제약: 전체 처리 1분 내 목표, 단계별 타임아웃 설정
  - 좌표 정합
    - 기본: 기준 템플릿의 base_width/height 대비 페이지 width/height 비율로 스케일링
    - 오프셋: UI 지정 오프셋 적용(옵션)
    - Could: ORB 기반 특징 매칭/호모그래피로 고급 정합
  - 영역 크롭
    - 각 필드 bbox_abs 계산 → 크롭 PNG 생성(필요시 저장)
  - OCR
    - Tesseract 실행
      - 언어: kor+eng
      - PSM: 필드 타입별 추천
        - 단일 라인(전화/금액/ID): psm 7
        - 블록 텍스트: psm 6
        - 날짜/숫자 위주: user-pattern/whitelist 적용
    - Confidence 추출, 원시 텍스트 수집
  - 후처리(정규화/검증)
    - 타입별 규칙: 날짜(YYYY-MM-DD 변환), 금액(숫자만/콤마), 주민번호 마스킹 옵션
    - 정규식 검증, 실패 시 is_valid=false, validation_errors 기록
  - 저장
    - extraction_fields에 raw_text/normalized/confidence/valid 기록
    - extraction_jobs 상태/소요시간 업데이트
- 출력: 결과 DB 반영
- 실패 처리
  - 단계별 Retry(최대 2회), 오류 코드 기록
  - 사용자에게 명확한 사유 제공(형식 미지원/품질 저하/시간 초과)

---

## 9. 템플릿 좌표 시스템 및 필드 타입
- 좌표 시스템
  - 템플릿 필드: 0~1 정규화 좌표(bbox_norm_x/y/w/h), page_index 포함
  - 적용 시: 페이지 픽셀 크기 × 정규화 좌표 → 절대 bbox 계산
- 필드 타입(예)
  - text, multiline_text, date, number, currency, phone, id, enum
- 검증 규칙
  - 정규식, 길이, enum, 범위(숫자), 날짜 파싱/형식화
- 유효성/경고
  - 타입 불일치/정규식 실패 시 경고, 저장 차단 옵션

---

## 10. 인증/인가(RBAC)
- Supabase Auth(서버 경유)
- 역할: analyst, curator, leader, operator
- 접근 제어
  - analyst: 템플릿/추출/보정
  - curator: 데이터셋/라운드/태깅
  - leader: 대시보드/리포트
  - operator: 사용자/권한/감사 로그
- Next.js 미들웨어에서 세션/RBAC 검사
- 감사 로그 전 행위 기록(action, target, user, time, ip, payload)

---

## 11. 감사 로깅 이벤트 스키마
- 주요 이벤트
  - TEMPLATE_CREATED/UPDATED/VERSIONED
  - DOCUMENT_UPLOADED/PAGES_RENDERED
  - EXTRACTION_REQUESTED/COMPLETED/FAILED
  - FIELD_CORRECTED
  - DATASET_CREATED/UPDATED
  - EXPORT_CREATED/DOWNLOADED
  - AUTH_LOGIN/LOGOUT
- 페이로드: 입력 파라미터 요약, 템플릿/문서/필드 식별자, 이전/이후 값(diff 요약)

---

## 12. 대시보드 지표 계산 로직
- 정확도(필드 단위): valid한 normalized_text == 정답(보정 후 확정값) 비율
- 보정률: 수정된 필드 수 / 전체 필드 수
- 처리시간: extraction_jobs.total_ms 평균/분포
- 라운드 전후 비교: 동일 템플릿/필드/기간 집합에 대해 baseline vs post 라운드 지표 차이
- 필터: 기간/템플릿/버전/필드/품질 태그

---

## 13. 파일 처리 및 에러 정책
- 업로드
  - 허용: PDF(이미지 포함), JPG/PNG/TIFF
  - 최대 20MB, MIME/시그니처 검사, 실패 사유 반환
- 변환
  - PDF → PNG(300DPI 고정), 페이지당 10초 타임아웃
- 저장
  - Storage 업로드 성공 시점까지 트랜잭션 유사 보장(메타-파일 정합 체크)
- 에러 메시지 표준
  - 코드형(code) + 한글 메시지 + 해결 가이드(예: 해상도 낮음, 회전 필요)

---

## 14. 비기능 요구 대응
- 성능
  - 워커 수 조절(코어 수 기준 N-1), 페이지 병렬 OCR 제한(메모리/CPU 고려)
  - 썸네일/미리보기 캐시
- 보안/프라이버시
  - 세션 타임아웃, 민감 정보 마스킹 옵션(주민번호 일부)
  - Storage 접근은 서버 서명 URL로 제한 시간 부여
  - 감사 로그 6개월 이상 보존, PII 최소화
- 확장성/운영성
  - 템플릿 100개/일 1,000건 처리 기준으로 워커 스케일 지침
  - 백프레셔: 큐 길이 임계치 초과 시 제출 제한/경고
- 신뢰성
  - 업로드/추출 재시도 정책
  - 임시 저장(폼 Auto-save), 보정 충돌 방지(Optimistic Lock with updated_at)
- 사용성
  - 온보딩 튜토리얼, 프리셋(날짜/금액/전화), 단축키
  - 색각 보정 팔레트 사용

---

## 15. 테스트 전략/검증 기준
- 유닛 테스트
  - 좌표 변환, 정규화/검증 함수, RBAC 가드
- 통합 테스트
  - 업로드→변환→OCR→저장 파이프라인(모의 파일)
- E2E(Playwright)
  - 템플릿 생성/저장/재로드
  - 단일 문서 처리 결과 1분 내 표시
  - 인라인 보정 및 이력 반영
  - CSV/JSON 내보내기 파일 메타 포함
  - RBAC로 메뉴/행동 제한 확인
- 성능 테스트
  - 표준 해상도 샘플 10건 배치 처리 SLA 준수
- 수용 기준 매핑
  - PRD 5.x 수용 기준을 테스트 케이스로 1:1 대응
  - 정확도 검증: 샘플 20건 핵심 필드 90% 달성 또는 개선 추세

---

## 16. 배포/운영 구성
- Docker Compose 서비스
  - web: Next.js 서버
  - worker: OCR 워커(Node + Tesseract + Poppler)
  - redis: BullMQ
  - supabase: 사내 제공 또는 Self-host(권장: 별도 운영)
- 환경 변수(예)
  - SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
  - STORAGE_BUCKET_TEMPLATES/DOCUMENTS/CROPS/EXPORTS
  - REDIS_URL
  - TESSERACT_LANGS=kor+eng
  - PDF_RENDER_DPI=300
  - MAX_UPLOAD_SIZE_MB=20
  - SESSION_SECRET
- 헬스체크
  - GET /api/health: DB/Redis/Storage 연결 상태
  - 워커: 큐 소비/주기적 하트비트

---

## 17. 백로그 분해/우선순위/의존성
- P0 Must
  - 템플릿 업로드/정의(에디터, 좌표 정규화, 버전 관리) [의존: PDF.js]
  - 문서 업로드/페이지 변환(PDF→PNG) [의존: Poppler]
  - 단일 문서 추출(OCR 파이프라인, 신뢰도) [의존: Tesseract, 큐/워커]
  - 검증/보정 UI(인라인 편집/유효성/하이라이트) [의존: 템플릿/추출 결과]
  - 데이터 큐레이션(데이터셋/태그/라운드) [의존: 보정 완료 데이터]
  - 접근 제어 및 감사 기본 [의존: Auth]
- P1 Should
  - 품질 대시보드/리포트(지표/필터/CSV) [의존: 추출/보정 데이터]
  - 멀티포맷 처리 보강(TIFF 등) [의존: 변환기]
  - 결과 내보내기 옵션(배치/메타 포함)
- P2 Could
  - 템플릿 적용 보조(회전/기울기/오프셋 UI, 간단 정합)
  - 고급 정합(OpenCV 특징 매칭)
  - HTR 보강(필기 인식 모델 실험), 사전/룰 학습 자동화

검증 완료 기준:
- 각 P0 항목에 대해 API/UI 통합 E2E 그린, SLA 만족, 감사 로그 기록 확인

---

## 18. 위험/완화
- 수기 다양성/저화질로 인한 인식 한계
  - 완화: 전처리 개선, 필드별 PSM/화이트리스트, 보정용 UX/단축키, 데이터 큐레이션
- 축척/기울기 차이로 정합 실패
  - 완화: 스케일/오프셋 매개변수 노출, Could 단계에서 정합 고도화
- 데이터 축적 지연
  - 완화: 큐레이션 라운드 운영, 태깅 UX 최적화
- 보안/컴플라이언스 강화
  - 완화: 서버 경유 스토리지, 마스킹 옵션, 감사 로그, RLS
- 리소스 병목
  - 완화: 워커 스케일, 페이지 동시성 제한, 큐 백프레셔

---

## 19. 지속 학습/개선(데이터 대사 작업)
- 데이터셋 구성
  - 검증 완료 문서/필드 패치, 품질 태그, 오류 유형(혼동 매트릭스) 수집
- 룰/사전 학습
  - 필드별 자주 발생 오탈자 사전 교정 규칙 생성(사전형 매핑)
  - 템플릿 버전별 사용자 사전(User Pattern, Tesseract configs) 관리
- 모델 개선(선택)
  - HTR(TrOCR/PaddleOCR 등) 실험용 파이프라인 분리
  - 라운드 전후 정확도 비교로 채택 기준 수립

---

## 20. UI/UX 세부 요구 결정
- 템플릿 에디터
  - PDF 뷰어 100% 스케일 기준, 정규화 좌표 계산 정확성 검증 버튼
  - 필드 프리셋(날짜/금액/전화/숫자), 중복 영역 경고
- 검증/보정
  - 필드 선택 시 원본 영역 하이라이트/줌
  - 단축키: 방향키 이동, Enter 승인, Esc 취소, Ctrl+S 저장
  - 타입 불일치 시 저장 차단/경고 메시지
- 대시보드
  - KPI 카드: 정확도/보정률/처리시간
  - 라운드 전후 비교 토글
  - CSV 내보내기(필터 메타 포함)
- 접근성
  - 색각 안전 팔레트, 포커스 표시, ARIA 라벨

---

## 21. 설치/운영 체크리스트
- Tesseract/Poppler 설치 확인 및 버전 고정
- Supabase Self-host 연결 정보/키 배포
- Storage 버킷/정책 생성
- Redis 가용성/퍼시스턴스 설정
- 워커 컨테이너에 폰트/locale 설정(ko_KR.UTF-8)
- 로그 회전/보존 정책

---

## 22. 수용 기준(요약, 결정론적)
- 템플릿 관리
  - 한 양식당 10개 이상 필드 저장/재로드 시 좌표/속성 정확히 복원
  - 필수 필드 누락 시 저장 차단 및 오류 메시지 노출
- 문서 처리
  - 업로드 성공/실패 명확 표기, 미지원 형식 사유 표시
  - 템플릿 적용 후 1분 이내 필드 결과/신뢰도 표시
- 검증/보정
  - 편집 저장 즉시 결과/이력 반영
  - 필드 클릭 시 원본 영역 하이라이트
  - 타입 불일치 경고 및 저장 차단 옵션
- 데이터 큐레이션
  - 검증 완료 문서를 데이터셋에 추가 가능
  - 문서 수/필드 카버리지/품질 태그 통계 조회 가능
  - 라운드 상태 변경 가능
- 대시보드/리포트
  - KPI 카드/추세 차트 제공, 전후 비교 가능
  - 필터 적용 CSV 내보내기 가능
- 접근 제어/감사
  - 역할에 따라 메뉴/행동 노출/제한
  - 감사 로그에서 사용자/행위/대상/시간 조회 가능

---

## 23. 모듈 간 인터페이스 요약
- TemplateEditor → API
  - POST /api/templates, /api/templates/{id}/versions
- DocumentUploader → API
  - POST /api/documents/upload
- Processor(Next.js) → Queue
  - enqueue(job: {documentId, templateVersionId})
- Worker → DB
  - extraction_jobs / extraction_fields upsert
- ReviewUI → API
  - PATCH /api/extractions/{jobId}/fields/{fieldId}
- CurationUI → API
  - POST /api/datasets, /api/datasets/{id}/add
- Dashboard → API
  - GET /api/metrics/*, POST /api/exports

---

## 24. 마이그레이션/롤백 전략
- DB 스키마 버저닝(SemVer)
- 템플릿 버전 고정: 과거 결과 재현성 보장
- OCR 엔진 파라미터 변경 시 engine_version 업데이트

---

## 25. 릴리스 마일스톤(실행 계획)
- 단계 1(MVP, 4~6주)
  - P0 Must 전 기능
  - SLA 측정: 1문서/1분, 보정 UI 200ms, 내보내기 포함
- 단계 2(3~4주)
  - 대시보드/리포트, 멀티포맷 확장, 내보내기 옵션 강화
- 단계 3(3~6주)
  - 템플릿 적용 보조(회전/기울기/오프셋), 사용성 개선
- 단계 4(지속)
  - RBAC/감사 고도화, 보존 정책/운영 자동화

---

## 26. 결정 요약(모호성 제거)
- 스택: Next.js + Supabase(Self-host) + Tesseract + Poppler + Redis(BullMQ)
- 통신: Supabase는 Next.js 서버에서만 접근(프론트 직결 금지)
- 좌표: 정규화 좌표(0~1) + 페이지 인덱스, 기본 스케일/오프셋 적용
- OCR: kor+eng, 필드 타입별 PSM, 후처리 정규화 필수
- 성능: 단일 문서 결과 1분 내 표시, 페이지 변환 300DPI
- 학습: 1차 룰/사전 기반 개선, 데이터 큐레이션 중심

---