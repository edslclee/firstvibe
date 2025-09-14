import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase/server-client'
import { createTemplateVersionSchema } from '@/lib/validation/template-schemas'
import { checkOverlap } from '@/lib/utils/coordinate-normalizer'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createServerClient()
    const templateId = params.id

    const { data: versions, error } = await supabase
      .from('template_versions')
      .select(`
        *,
        template_fields (*)
      `)
      .eq('template_id', templateId)
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json(
        { ok: false, error: { code: 'DB_ERROR', message: error.message } },
        { status: 500 }
      )
    }

    return NextResponse.json({ ok: true, data: versions })
  } catch (error) {
    console.error('Error fetching template versions:', error)
    return NextResponse.json(
      { ok: false, error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } },
      { status: 500 }
    )
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createServerClient()
    const templateId = params.id
    const body = await request.json()

    // Override templateId from URL
    body.templateId = templateId

    // Validate input
    const validationResult = createTemplateVersionSchema.safeParse(body)
    if (!validationResult.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid input',
            details: validationResult.error.errors,
          },
        },
        { status: 400 }
      )
    }

    const { version, description, fields } = validationResult.data

    // Check if template exists
    const { data: template, error: templateError } = await supabase
      .from('templates')
      .select('id, name')
      .eq('id', templateId)
      .single()

    if (templateError || !template) {
      return NextResponse.json(
        { ok: false, error: { code: 'NOT_FOUND', message: 'Template not found' } },
        { status: 404 }
      )
    }

    // Check for field overlaps
    const overlappingFields: Array<[number, number]> = []
    for (let i = 0; i < fields.length; i++) {
      for (let j = i + 1; j < fields.length; j++) {
        if (fields[i].pageIndex === fields[j].pageIndex) {
          const overlap = checkOverlap(
            {
              x: fields[i].bboxNormX,
              y: fields[i].bboxNormY,
              width: fields[i].bboxNormW,
              height: fields[i].bboxNormH,
            },
            {
              x: fields[j].bboxNormX,
              y: fields[j].bboxNormY,
              width: fields[j].bboxNormW,
              height: fields[j].bboxNormH,
            }
          )
          if (overlap) {
            overlappingFields.push([i, j])
          }
        }
      }
    }

    if (overlappingFields.length > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'FIELD_OVERLAP',
            message: 'Some fields have overlapping regions',
            details: overlappingFields.map(([i, j]) => ({
              field1: fields[i].name,
              field2: fields[j].name,
            })),
          },
        },
        { status: 400 }
      )
    }

    // Start transaction
    const { data: templateVersion, error: versionError } = await supabase
      .from('template_versions')
      .insert({
        template_id: templateId,
        version,
        description,
        mapping_strategy: 'coordinate',
        field_count: fields.length,
      })
      .select()
      .single()

    if (versionError) {
      return NextResponse.json(
        { ok: false, error: { code: 'DB_ERROR', message: versionError.message } },
        { status: 500 }
      )
    }

    // Insert fields
    const fieldsToInsert = fields.map((field) => ({
      template_version_id: templateVersion.id,
      name: field.name,
      label: field.label,
      type: field.type,
      required: field.required,
      page_index: field.pageIndex,
      bbox_norm_x: field.bboxNormX,
      bbox_norm_y: field.bboxNormY,
      bbox_norm_w: field.bboxNormW,
      bbox_norm_h: field.bboxNormH,
      regex: field.regex,
      min_length: field.minLength,
      max_length: field.maxLength,
      enum_values_json: field.enumValues ? { values: field.enumValues } : null,
      hint: field.hint,
      priority: field.priority,
    }))

    const { error: fieldsError } = await supabase
      .from('template_fields')
      .insert(fieldsToInsert)

    if (fieldsError) {
      // Try to clean up version
      await supabase.from('template_versions').delete().eq('id', templateVersion.id)

      return NextResponse.json(
        { ok: false, error: { code: 'DB_ERROR', message: fieldsError.message } },
        { status: 500 }
      )
    }

    // Log audit event
    await supabase.from('audit_logs').insert({
      user_id: null, // TODO: Get from auth session
      action: 'TEMPLATE_VERSION_CREATED',
      target_type: 'template_version',
      target_id: templateVersion.id,
      payload_json: { templateId, version, fieldCount: fields.length },
    })

    // Fetch complete version with fields
    const { data: completeVersion } = await supabase
      .from('template_versions')
      .select(`
        *,
        template_fields (*)
      `)
      .eq('id', templateVersion.id)
      .single()

    return NextResponse.json(
      { ok: true, data: completeVersion },
      { status: 201 }
    )
  } catch (error) {
    console.error('Error creating template version:', error)
    return NextResponse.json(
      { ok: false, error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } },
      { status: 500 }
    )
  }
}