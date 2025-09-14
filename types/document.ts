export interface Document {
  id: string
  originalFilename: string
  mimeType: string
  sizeBytes: number
  pageCount: number
  status: DocumentStatus
  uploadedBy: string
  createdAt: Date
  templateVersionId?: string
  processingNotes?: string
}

export type DocumentStatus =
  | 'uploaded'
  | 'processing'
  | 'processed'
  | 'failed'
  | 'validated'

export interface DocumentPage {
  id: string
  documentId: string
  pageIndex: number
  widthPx: number
  heightPx: number
  dpi: number
  imagePath: string
  createdAt: Date
}

export interface ExtractionJob {
  id: string
  documentId: string
  templateVersionId: string
  status: JobStatus
  engineVersion: string
  startedAt?: Date
  completedAt?: Date
  totalMs?: number
  errorCode?: string
}

export type JobStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled'

export interface ExtractionField {
  id: string
  extractionJobId: string
  templateFieldId: string
  pageIndex: number
  bboxAbsX: number
  bboxAbsY: number
  bboxAbsW: number
  bboxAbsH: number
  rawText: string
  normalizedText: string
  confidence: number
  isValid: boolean
  validationErrors?: ValidationError[]
  createdAt: Date
}

export interface ValidationError {
  field: string
  rule: string
  message: string
}

export interface Correction {
  id: string
  extractionFieldId: string
  oldValue: string
  newValue: string
  correctedBy: string
  correctedAt: Date
  reason?: string
  validationPassed: boolean
}