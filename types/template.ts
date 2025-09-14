export interface Template {
  id: string
  name: string
  description?: string
  baseWidth: number
  baseHeight: number
  baseDpi: number
  baseFormat: string
  createdBy: string
  createdAt: Date
  isActive: boolean
}

export interface TemplateVersion {
  id: string
  templateId: string
  version: string
  description?: string
  createdAt: Date
  mappingStrategy: 'coordinate' | 'feature' | 'hybrid'
  fieldCount: number
  alignmentHint?: string
}

export interface TemplateField {
  id: string
  templateVersionId: string
  name: string
  label: string
  type: FieldType
  required: boolean
  pageIndex: number
  bboxNormX: number // 0-1 normalized coordinate
  bboxNormY: number // 0-1 normalized coordinate
  bboxNormW: number // 0-1 normalized width
  bboxNormH: number // 0-1 normalized height
  regex?: string
  minLength?: number
  maxLength?: number
  enumValues?: string[]
  hint?: string
  priority: number
  createdAt: Date
}

export type FieldType =
  | 'text'
  | 'multiline_text'
  | 'date'
  | 'number'
  | 'currency'
  | 'phone'
  | 'email'
  | 'id'
  | 'enum'
  | 'checkbox'
  | 'signature'
  | 'image'
  | 'handwritten'

export interface FieldValidationRule {
  type: 'regex' | 'length' | 'enum' | 'range' | 'format'
  value: any
  message?: string
}

export interface CreateTemplateDto {
  name: string
  description?: string
  baseFile?: File
}

export interface CreateTemplateVersionDto {
  templateId: string
  version: string
  description?: string
  fields: Omit<TemplateField, 'id' | 'templateVersionId' | 'createdAt'>[]
}

export interface FieldDrawingData {
  id?: string // 고유 ID 추가
  x: number
  y: number
  width: number
  height: number
  pageIndex: number
}