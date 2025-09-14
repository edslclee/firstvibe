import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase/server-client'
import sharp from 'sharp'

const MAX_FILE_SIZE = parseInt(process.env.MAX_UPLOAD_SIZE_MB || '20') * 1024 * 1024

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createServerClient()
    const templateId = params.id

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

    // Get file from form data
    const formData = await request.formData()
    const file = formData.get('file') as File

    if (!file) {
      return NextResponse.json(
        { ok: false, error: { code: 'NO_FILE', message: 'No file provided' } },
        { status: 400 }
      )
    }

    // Validate file type
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/tiff']
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'INVALID_FILE_TYPE',
            message: `File type not allowed. Allowed types: ${allowedTypes.join(', ')}`,
          },
        },
        { status: 400 }
      )
    }

    // Validate file size
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: 'FILE_TOO_LARGE',
            message: `File size exceeds maximum of ${process.env.MAX_UPLOAD_SIZE_MB}MB`,
          },
        },
        { status: 400 }
      )
    }

    // Convert file to buffer
    const buffer = Buffer.from(await file.arrayBuffer())

    // Get image metadata (for images)
    let width = 0
    let height = 0
    let format = file.type

    if (file.type.startsWith('image/')) {
      try {
        const metadata = await sharp(buffer).metadata()
        width = metadata.width || 0
        height = metadata.height || 0
      } catch (error) {
        console.error('Error reading image metadata:', error)
      }
    } else if (file.type === 'application/pdf') {
      // For PDF, we'll need to extract the first page and get dimensions
      // This will be handled by the worker process
      format = 'pdf'
    }

    // Upload to Supabase Storage
    const fileName = `${templateId}/base/${Date.now()}_${file.name}`
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('templates')
      .upload(fileName, buffer, {
        contentType: file.type,
        upsert: true,
      })

    if (uploadError) {
      return NextResponse.json(
        {
          ok: false,
          error: { code: 'UPLOAD_ERROR', message: uploadError.message },
        },
        { status: 500 }
      )
    }

    // Update template with file information
    const { error: updateError } = await supabase
      .from('templates')
      .update({
        base_width_px: width,
        base_height_px: height,
        base_format: format,
      })
      .eq('id', templateId)

    if (updateError) {
      // Try to delete uploaded file
      await supabase.storage.from('templates').remove([fileName])

      return NextResponse.json(
        {
          ok: false,
          error: { code: 'UPDATE_ERROR', message: updateError.message },
        },
        { status: 500 }
      )
    }

    // Log audit event
    await supabase.from('audit_logs').insert({
      user_id: null, // TODO: Get from auth session
      action: 'TEMPLATE_FILE_UPLOADED',
      target_type: 'template',
      target_id: templateId,
      payload_json: { fileName, fileSize: file.size, fileType: file.type },
    })

    return NextResponse.json(
      {
        ok: true,
        data: {
          templateId,
          fileName,
          path: uploadData.path,
          width,
          height,
          format,
        },
      },
      { status: 200 }
    )
  } catch (error) {
    console.error('Error uploading template file:', error)
    return NextResponse.json(
      { ok: false, error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } },
      { status: 500 }
    )
  }
}