# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is an internal document processing web application for custom form recognition and learning. The system enables template-based OCR extraction from standardized forms, supporting both handwritten and printed text with continuous learning capabilities.

**Tech Stack:**
- Frontend: Next.js 14 (App Router), React 18
- Backend: Next.js Route Handlers (server-only), Node.js 18 LTS
- Database/Auth/Storage: Supabase Self-Hosted (PostgreSQL, Auth, Storage)
- OCR Engine: Tesseract OCR CLI (Korean + English)
- Queue/Worker: BullMQ + Redis
- PDF Processing: Poppler (pdftoppm), PDF.js
- Image Processing: Sharp, OpenCV (optional)
- UI Components: react-konva (drawing), react-pdf (viewing), react-chartjs-2 (dashboard)

## Critical Architecture Decisions

1. **All Supabase communication happens ONLY through Next.js backend** - Frontend has no direct access to Supabase
2. **Coordinate System**: Templates use normalized coordinates (0-1) with page index
3. **File Processing**: PDF → PNG conversion at 300 DPI fixed resolution
4. **Performance Targets**:
   - Single document extraction: < 1 minute
   - UI response: < 200ms
   - Dashboard query: < 3 seconds

## Common Development Commands

```bash
# Development
npm run dev          # Start Next.js development server
npm run dev:worker   # Start worker process for OCR tasks

# Build & Production
npm run build        # Build Next.js application
npm run start        # Start production server

# Testing
npm run test         # Run unit tests with Vitest
npm run test:e2e     # Run E2E tests with Playwright

# Code Quality
npm run lint         # Check code with ESLint
npm run typecheck    # TypeScript type checking
npm run format       # Format code with Prettier

# Docker Operations
docker compose up    # Start all services (web, worker, redis)
docker compose logs -f worker  # Monitor worker logs
```

## Project Structure

```
/app                    # Next.js App Router pages
  /(public)            # Public routes (login, landing)
  /dashboard           # Dashboard UI
  /templates           # Template management
  /documents           # Document processing
  /datasets            # Data curation
  /api                 # Route Handlers (server-only)

/components            # React components
  /template-editor     # PDF viewer, field drawing
  /document-viewer     # OCR result display, correction UI
  /forms              # Shared form components
  /charts             # Dashboard visualizations

/lib                   # Server-side utilities
  supabase-server-client  # Supabase client factory
  auth/rbac              # Role-based access control
  validation             # Zod schemas
  storage               # File upload/download helpers
  postprocess           # OCR result normalization

/workers              # Background worker processes
  /extraction         # OCR pipeline implementation
  /shared            # Shared types and constants

/types                # TypeScript type definitions
```

## Key Workflows

### Template Definition (Priority: P0)
1. Upload base form (PDF/image)
2. Draw field regions using normalized coordinates
3. Define field properties (name, type, validation rules)
4. Save template version

### Document Processing (Priority: P0)
1. Upload document (PDF/image, max 20MB)
2. Select template version
3. Queue extraction job → Worker performs OCR
4. Display results with confidence scores
5. Manual correction if needed
6. Export to CSV/JSON

### Data Curation (Priority: P0)
1. Select validated documents
2. Add quality tags (low quality, skewed, handwritten)
3. Organize into datasets/rounds
4. Track improvement metrics

## Database Schema Key Tables

- `templates` - Base template definitions
- `template_versions` - Versioned template configurations
- `template_fields` - Field definitions with normalized coordinates
- `documents` - Uploaded document metadata
- `extraction_jobs` - OCR processing jobs
- `extraction_fields` - OCR results per field
- `corrections` - Manual correction history
- `datasets` - Training data collections
- `audit_logs` - All user actions

## API Endpoints Pattern

All APIs follow `/api/*` pattern with server-only access:
- Authentication: `/api/auth/*`
- Templates: `/api/templates/*`
- Documents: `/api/documents/*`
- Extractions: `/api/extractions/*`
- Datasets: `/api/datasets/*`
- Metrics: `/api/metrics/*`
- Exports: `/api/exports/*`

Response format: `{ok: boolean, data?: any, error?: {code, message, details?}}`

## Environment Variables

Required environment variables (see config/.env.sample):
- `SUPABASE_URL` - Supabase instance URL
- `SUPABASE_SERVICE_ROLE_KEY` - Server-side key
- `REDIS_URL` - Redis connection for queues
- `SESSION_SECRET` - Session encryption key
- `TESSERACT_LANGS` - OCR languages (default: kor+eng)
- `PDF_RENDER_DPI` - PDF rendering resolution (default: 300)
- `MAX_UPLOAD_SIZE_MB` - Upload limit (default: 20)

## OCR Pipeline Details

1. **Document Loading**: PDF → PNG conversion using pdftoppm at 300 DPI
2. **Preprocessing**: Rotation, deskew (optional), binarization
3. **Coordinate Mapping**: Scale from normalized (0-1) to absolute pixels
4. **Field Extraction**: Crop regions and run Tesseract OCR
5. **Post-processing**: Type-specific normalization (dates, amounts, IDs)
6. **Storage**: Save raw text, normalized text, and confidence scores

Tesseract PSM modes by field type:
- Single line (ID, phone): PSM 7
- Block text: PSM 6
- Date/number: Apply whitelist patterns

## Security & Access Control

- **RBAC Roles**: analyst, curator, leader, operator
- **Session-based auth** with timeout
- **Audit logging** for all significant actions
- **Storage access** via signed URLs with expiration
- **Sensitive data masking** options available

## Testing Requirements

Before committing:
1. Run `npm run typecheck` - Must pass without errors
2. Run `npm run lint` - Fix any errors
3. Run `npm run test` - Unit tests must pass
4. For UI changes: Update E2E tests

## Performance Considerations

- Worker concurrency: N-1 CPU cores
- Page-level OCR parallelism limited by memory
- Thumbnail/preview caching recommended
- Queue backpressure at threshold limits

## Common Issues & Solutions

1. **OCR accuracy issues**: Check image quality, adjust PSM mode, verify language data
2. **Template alignment fails**: Verify coordinate normalization, check page scaling
3. **Slow processing**: Monitor worker logs, check Redis queue length
4. **Upload failures**: Verify file size/format, check storage permissions

## Dependencies Installation (On-premise)

System packages required:
```bash
# Ubuntu/Debian
apt-get install tesseract-ocr tesseract-ocr-kor tesseract-ocr-eng
apt-get install poppler-utils
apt-get install imagemagick

# Alpine (Docker)
apk add tesseract-ocr tesseract-ocr-data-kor tesseract-ocr-data-eng
apk add poppler-utils
```

## MVP Success Criteria

- Template with 10+ fields saves/reloads correctly
- Single document extraction completes in < 1 minute
- Field-level accuracy reaches 90% for good quality scans
- Correction time per document < 3 minutes
- Audit logs capture all major actions