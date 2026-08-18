# AI Channel Letters

Web app sederhana untuk desain & render sign channel letter berbasis AI —
mengikuti alur: **Logo/Text → Wall → Sign Spec → AI Render (day/night) →
Review + Chat Revisi → Approve → Export PDF**.

- **Backend**: NestJS (TypeScript) + Prisma + PostgreSQL (pgvector) + LangGraph + OpenAI
- **Frontend**: React (Vite)

## Arsitektur singkat

```
frontend/  React wizard (Logo -> Wall -> Spec) + halaman Review (render, spec sheet, chat)
backend/
  src/designs/     CRUD design (logo, wall+posisi, spec)
  src/wall-presets/ daftar preset wall
  src/uploads/     upload logo/wall photo + background removal (lokal, @imgly/background-removal-node)
  src/render/      LangGraph RenderGraph: preset wall -> generate; custom wall -> edit foto asli
  src/revision/    LangGraph RevisionGraph: interpret_instruction -> (regenerate_render)
                   + ChatMemoryRepository (pgvector RAG untuk histori chat)
  src/export/      generate PDF report (pdfkit), layout mengikuti contoh proof
  src/common/      ImageGenProvider (abstraksi, impl OpenAI: generate + edit), prompt builder, storage
  prisma/schema.prisma   Design, SignSpec, Render, ChatMessage(vector), WallPreset
frontend/
  src/utils/homography.ts           math perspective transform (dipakai koreksi foto wall)
  src/components/PerspectiveCorrectionCanvas.tsx   drag 4 sudut -> warp foto jadi frontal
  src/components/LogoPositioner.tsx                drag & resize logo di atas wall
```

### Kenapa LangGraph & pgvector dipakai di sini
- **LangGraph** mengatur alur multi-step yang non-trivial: generate render (beberapa
  panggilan image-gen berurutan) dan revisi chat (interpretasi instruksi → putuskan apakah
  perlu re-render → regenerate → balas). Ini bukan satu LLM call biasa, tapi state graph
  dengan percabangan (`needsRerender`).
- **pgvector** menyimpan embedding tiap pesan chat per desain, supaya agent revisi bisa
  retrieve konteks yang relevan secara semantik (bukan cuma N pesan terakhir) — berguna
  kalau histori revisinya panjang.

## Safety Filter & Resilience

Dua lapisan production-readiness yang ditambahkan di atas MVP awal:

**Safety Filter** (`src/common/moderation.service.ts`) — node `safety_filter` di paling
depan `RevisionGraph`, sebelum `interpret_instruction`. Setiap instruksi chat revisi dicek ke
OpenAI Moderation API dulu; kalau ke-flag, graph langsung short-circuit ke `blocked_reply`
**tanpa pernah memanggil chat model atau image-gen** (hemat biaya + cegah instruksi berbahaya
sampai ke LLM). Sengaja didesain **fail-open**: kalau moderation API-nya sendiri down/timeout,
pesan tetap diloloskan (di-log sebagai warning) — supaya outage di satu dependency nggak
mem-block semua user. Trade-off ini bisa dibalik ke fail-closed kalau kebijakanmu butuh lebih ketat.

**Resilience** (`src/common/resilience.ts`) — `CircuitBreaker` (closed → open → half-open),
`withRetry` (exponential backoff, skip retry untuk error 4xx yang nggak akan berubah hasilnya
walau diulang — cuma retry untuk 429/5xx/network error), dan `withTimeout`, digabung jadi
`withResilience()`. Dipasang di:
- `OpenAiImageProvider` — breaker terpisah untuk `generateImage` vs `editImage` (outage di satu
  endpoint nggak ikut nge-trip yang lain)
- `ChatOpenAI.invoke` di node `interpret_instruction`
- `OpenAiModerationChecker`

Kalau breaker lagi open, `RenderService`/`RevisionService` menerjemahkannya jadi HTTP 503
(`ServiceUnavailableException`) dengan pesan yang jelas, bukan 500 generik — dan status design
otomatis di-revert ke `DRAFT` supaya nggak nyangkut selamanya di `RENDERING`.

## Context Cache

Node `context_cache_check` (`src/common/context-cache.service.ts`) ditaruh **paling depan**
`RevisionGraph`, sebelum bahkan Safety Filter — kalau instruksi chat revisi persis sama
(case/whitespace-insensitive) **dan** state spec design juga persis sama seperti request
sebelumnya, hasilnya (spec patch, render day/night, reply) langsung dipakai ulang dari cache
in-memory, **tanpa** panggil moderation API, chat model, atau image-gen sama sekali — hemat
biaya & latency penuh.

Cache di-key dari `(designId, JSON spec saat ini, instruksi ternormalisasi)` — bukan cuma
`(designId, instruksi)` — supaya otomatis invalid kalau design-nya sudah berubah sejak instruksi
yang sama terakhir diajukan (nggak akan pernah nyajiin render yang basi/salah). Kalau konten
di-blok Safety Filter, hasil blokir itu juga di-cache (biar instruksi buruk yang diulang-ulang
nggak biaya moderation call lagi). Ada TTL (default 1 jam) dan batas ukuran (default 500 entry,
evict yang paling lama) biar memori nggak bengkak tanpa batas. Single-process `Map` — cocok untuk
scope app ini (tanpa auth, single instance); ganti ke Redis kalau nanti perlu multi-instance.

## Prasyarat
- Node.js 20+
- Docker (untuk Postgres+pgvector) — atau Postgres yang sudah ada extension `vector`
- API key OpenAI (untuk `gpt-image-1`, embeddings, dan chat model)

## Setup

### 1. Database
```bash
docker compose up -d
```
Ini menjalankan Postgres dengan image `pgvector/pgvector:pg16` (extension vector sudah include).

### 2. Backend
```bash
cd backend
cp .env.example .env
# isi OPENAI_API_KEY di .env

npm install
npx prisma migrate dev --name init   # buat tabel + enable extension vector
npm run prisma:seed                  # isi wall presets
npm run start:dev                    # jalan di http://localhost:3001
```

### 3. Frontend
```bash
cd frontend
npm install
npm run dev    # jalan di http://localhost:5173
```

Buka `http://localhost:5173`.

## Alur pemakaian
1. **New Design** → isi teks sign dan/atau upload file logo (bisa langsung "Eliminate Background")
   → pilih **Preset Wall** atau **Upload Photo** (kalau upload: tarik 4 sudut untuk koreksi
   perspektif foto dinding, lalu posisikan & resize logo langsung di atas foto lewat drag)
   → isi Sign Specification.
2. Klik **Generate AI Render** → backend menjalankan `RenderGraph`:
   - Preset wall → text-to-image (`images.generate`) berdasarkan prompt yang disusun dari spec.
   - Upload wall photo → image-edit (`images.edit`) langsung di atas foto asli, supaya wall-nya
     tetap foto asli kamu (bukan reinterpretasi AI), day & night sama-sama di-edit dari foto asli
     (bukan edit-of-edit).
3. Di halaman **Review**: toggle Day/Night, lihat spec sheet, dan **Request revisions** lewat chat
   — memicu `RevisionGraph`, yang juga tau membedakan preset vs custom wall saat regenerate.
4. **Approve Design** lalu **Export PDF**.

## Catatan pengembangan lanjutan (belum termasuk di versi ini)
- Auth / multi-user
- Retry/queue untuk pemanggilan image-gen (saat ini sinkron, bisa timeout kalau lambat)
- Interpolasi bilinear untuk perspective warp (saat ini nearest-neighbor — hasil matematisnya
  sudah benar/lurus sempurna, tapi garis tipis bisa terlihat sedikit bergerigi di preview)

## Status validasi

Kode ini sudah divalidasi sebagian tanpa akses ke OpenAI API (lingkungan development
saya tidak bisa memanggil `api.openai.com`). Yang **sudah** dites terhadap Postgres+pgvector
asli dan/atau lolos type-check menyeluruh:

- ✅ Schema Prisma (termasuk `customWallImageUrl`, `wallPresetId` opsional) diterjemahkan ke DDL
  dan berhasil dijalankan di Postgres 16 + pgvector 0.6, termasuk insert dengan wall custom
  (tanpa `wallPresetId`)
- ✅ Raw SQL di `ChatMemoryRepository` — insert + similarity search pgvector, hasilnya memang
  paling relevan secara semantik
- ✅ `RenderGraph` (LangGraph) — dua jalur teruji: preset wall (`generateImage`, text-to-image)
  dan custom wall upload (`editImage`, image-to-image di atas foto asli); dikonfirmasi day & night
  sama-sama pakai foto asli sebagai base (bukan edit-of-edit)
- ✅ `RevisionGraph` (LangGraph) — conditional edge `needsRerender` teruji dua arah, termasuk
  parsing balasan LLM yang dibungkus ` ```json ` code fence dan fallback saat bukan JSON valid
- ✅ `UploadsService` — save file, round-trip read (dipakai `RenderService` buat baca wall custom),
  validasi mimetype, dan **background removal beneran** (model ONNX ter-download & jalan lokal,
  hasil dicek visual — background berhasil dihapus jadi transparan)
- ✅ Math homography (`homography.ts`) — solve & apply diuji: exact corner mapping, identity
  mapping, dan **collinearity check** (titik-titik sepanjang garis lurus tetap collinear setelah
  transform, deviasi 0.0000px) — properti fundamental yang membuktikan transform-nya valid
  secara matematis, dites dengan `node-canvas` menggunakan foto wall bikinan sendiri
- ✅ Export PDF — hasil render divisualkan (di-convert ke gambar) dan dicek layoutnya
- ✅ `resilience.ts` — `withTimeout`, `withRetry` (termasuk exhaust-then-throw), dan
  `CircuitBreaker` (closed→open→half-open→closed, termasuk fail-fast saat open) semuanya diuji
- ✅ Safety Filter (`safety_filter` node) — dites dua arah: instruksi yang ke-flag benar-benar
  short-circuit ke `blocked_reply` **tanpa pernah** memanggil chat model/image-gen; instruksi
  aman lanjut normal. **Fail-open juga tervalidasi nyata**: `api.openai.com` ternyata diblokir
  di sandbox saya (403 `host_not_allowed`) — dan perilakunya persis sesuai desain: gagal → log
  warning → request tetap diloloskan, bukan error ke user
- ✅ Context Cache (`context_cache_check` node) — dites 4 skenario: cache miss pertama kali
  (chat model + image gen dipanggil), cache hit di panggilan identik (0 panggilan tambahan,
  hasil sama persis termasuk gambar), cache **otomatis miss** kalau spec berubah (mencegah
  render basi), dan cache miss untuk design berbeda. Juga diuji normalisasi (case/whitespace),
  TTL expiry, dan eviction saat kapasitas penuh

**Bug yang ketemu & sudah diperbaiki selama proses ini:**
1. `revision.graph.ts` — variable shadowing yang bikin chat model tidak bisa di-inject.
2. `export.service.ts` — footer PDF melewati `margin.bottom` default PDFKit, menyebabkan halaman
   kosong kedua. Sudah diperbaiki.
3. `tsconfig.json` (backend) — opsi `baseUrl` deprecated di TypeScript 6, dihapus karena memang
   tidak dipakai untuk path mapping.
4. `uploads.service.ts` — `Buffer` tidak bisa langsung dijadikan `BlobPart` di TypeScript strict
   mode, diperbaiki dengan `new Uint8Array(buffer)`.
5. Beberapa test script perlu update signature setelah `buildRevisionGraph` nambah parameter
   `moderationChecker` (mis. `test-json-fence.ts` sempat gagal karena default-nya construct
   `OpenAiModerationChecker` asli yang butuh `OPENAI_API_KEY`) — diperbaiki dengan inject fake
   moderation checker di test yang nggak relevan sama moderation.

**Belum bisa divalidasi di lingkungan saya** (butuh akses `api.openai.com` + API key asli):
- Panggilan nyata ke `gpt-image-1` untuk `images.generate` maupun `images.edit`
- Panggilan nyata ke chat model (`interpret_instruction` node)
- Full request/response NestJS + Prisma Client (Prisma query engine tidak bisa di-download
  di sandbox saya)
- Interaksi drag-and-drop `PerspectiveCorrectionCanvas` dan `LogoPositioner` di browser
  sungguhan (matematikanya sudah tervalidasi terpisah, tapi belum pernah dites lewat UI asli)

Script test ada di `backend/scripts/` (`npx ts-node --compiler-options '{"module":"commonjs"}' scripts/<nama-file>.ts`):
- `test-pgvector-sql.ts`, `test-render-graph.ts`, `test-render-graph-custom-wall.ts`,
  `test-revision-graph.ts`, `test-json-fence.ts`, `test-export-pdf.ts`,
  `test-uploads-service.ts`, `test-remove-background.ts`


