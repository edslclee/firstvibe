import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase/server-client'
import { createTemplateSchema } from '@/lib/validation/template-schemas'
import { z } from 'zod'

export async function GET(request: NextRequest) {
  try {
    const supabase = createServerClient()
    const { searchParams } = new URL(request.url)
    const isActive = searchParams.get('active') !== 'false'

    const { data: templates, error } = await supabase
      .from('templates')
      .select(`
        *,
        template_versions (
          id,
          version,
          created_at,
          field_count
        )
      `)
      .eq('is_active', isActive)
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json(
        { ok: false, error: { code: 'DB_ERROR', message: error.message } },
        { status: 500 }
      )
    }

    return NextResponse.json({ ok: true, data: templates })
  } catch (error) {
    console.error('Error fetching templates:', error)
    return NextResponse.json(
      { ok: false, error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = createServerClient()
    const body = await request.json()

    // Validate input
    const validationResult = createTemplateSchema.safeParse(body)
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

    const { name, description } = validationResult.data

    // Create template with default dimensions (will be updated after file upload)
    const { data: template, error } = await supabase
      .from('templates')
      .insert({
        name,
        description,
        base_width_px: 0,
        base_height_px: 0,
        base_dpi: 300,
        base_format: 'pending',
        created_by: null, // TODO: Get from auth session
        is_active: true,
      })
      .select()
      .single()

    if (error) {
      return NextResponse.json(
        { ok: false, error: { code: 'DB_ERROR', message: error.message } },
        { status: 500 }
      )
    }

    // Log audit event
    await supabase.from('audit_logs').insert({
      user_id: null, // TODO: Get from auth session
      action: 'TEMPLATE_CREATED',
      target_type: 'template',
      target_id: template.id,
      payload_json: { name },
    })

    return NextResponse.json(
      { ok: true, data: template },
      { status: 201 }
    )
  } catch (error) {
    console.error('Error creating template:', error)
    return NextResponse.json(
      { ok: false, error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } },
      { status: 500 }
    )
  }
}