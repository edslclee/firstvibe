import { z } from 'zod'

export const fieldTypeEnum = z.enum([
  'text',
  'multiline_text',
  'date',
  'number',
  'currency',
  'phone',
  'email',
  'id',
  'enum',
  'checkbox',
  'signature',
  'image',
  'handwritten',
])

export const createTemplateSchema = z.object({
  name: z.string().min(1, 'Template name is required').max(255),
  description: z.string().optional(),
})

export const templateFieldSchema = z.object({
  name: z.string().min(1, 'Field name is required').max(255),
  label: z.string().min(1, 'Field label is required').max(255),
  type: fieldTypeEnum,
  required: z.boolean().default(false),
  pageIndex: z.number().int().min(0).default(0),
  bboxNormX: z.number().min(0).max(1).optional(),
  bboxNormY: z.number().min(0).max(1).optional(),
  bboxNormW: z.number().min(0).max(1).optional(),
  bboxNormH: z.number().min(0).max(1).optional(),
  regex: z.string().optional(),
  minLength: z.number().int().min(0).optional(),
  maxLength: z.number().int().min(0).optional(),
  enumValues: z.array(z.string()).optional(),
  hint: z.string().optional(),
  priority: z.number().int().default(0),
})

export const createTemplateVersionSchema = z.object({
  templateId: z.string().uuid(),
  version: z.string().min(1).max(50),
  description: z.string().optional(),
  fields: z.array(templateFieldSchema).min(1, 'At least one field is required'),
})

export const updateTemplateFieldSchema = templateFieldSchema.partial()

export type CreateTemplateInput = z.infer<typeof createTemplateSchema>
export type TemplateFieldInput = z.infer<typeof templateFieldSchema>
export type CreateTemplateVersionInput = z.infer<typeof createTemplateVersionSchema>
export type UpdateTemplateFieldInput = z.infer<typeof updateTemplateFieldSchema>