'use client'

import React, { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import PDFViewer from '@/components/template-editor/PDFViewer'
import FieldDrawer from '@/components/template-editor/FieldDrawer'
import FieldPropertiesPanel from '@/components/template-editor/FieldPropertiesPanel'
import { FieldDrawingData } from '@/types/template'
import { TemplateFieldInput } from '@/lib/validation/template-schemas'
import { normalizeCoordinates } from '@/lib/utils/coordinate-normalizer'

export default function NewTemplatePage() {
  const router = useRouter()
  const [templateName, setTemplateName] = useState('')
  const [templateDescription, setTemplateDescription] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [pageInfo, setPageInfo] = useState<{ width: number; height: number } | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(0)
  const [isDrawingMode, setIsDrawingMode] = useState(false)
  const [fields, setFields] = useState<FieldDrawingData[]>([])
  const [fieldProperties, setFieldProperties] = useState<Record<string, TemplateFieldInput>>({})
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Generate unique ID for fields
  const generateFieldId = () => {
    return `field-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = e.target.files?.[0]
    if (uploadedFile) {
      setFile(uploadedFile)
      setFields([])
      setFieldProperties({})
      setSelectedFieldId(null)
    }
  }

  const handlePageLoad = (info: { width: number; height: number; pageNumber: number }) => {
    setPageInfo({ width: info.width, height: info.height })
  }

  const handleFieldsChange = (newFields: FieldDrawingData[]) => {
    console.log('handleFieldsChange called with:', newFields)
    console.log('Current fields before change:', fields)

    // FieldDrawer에서 넘어온 현재 페이지의 필드들에 ID 부여
    const fieldsWithIds = newFields.map(field => {
      // 이미 ID가 있는 필드는 그대로 유지
      if (field.id) {
        return field
      }
      // ID가 없는 새 필드에만 ID 부여
      return { ...field, id: generateFieldId() }
    })

    // 다른 페이지의 필드들 유지
    const otherPageFields = fields.filter(f => f.pageIndex !== currentPage - 1)

    // 전체 필드 리스트 업데이트
    const allFields = [...otherPageFields, ...fieldsWithIds]
    setFields(allFields)

    console.log('Updated fields after change:', allFields)

    // 새로 추가된 필드 찾기 (이전에 없던 필드)
    const newField = fieldsWithIds.find(f => f.id && !fields.some(existing => existing.id === f.id))
    if (newField && newField.id) {
      setSelectedFieldId(newField.id)
    }
  }

  const handleFieldSelect = (fieldId: string | null) => {
    setSelectedFieldId(fieldId)
  }

  const handleFieldPropertiesSave = (properties: TemplateFieldInput) => {
    console.log('=== handleFieldPropertiesSave START ===')
    console.log('Received properties:', properties)
    console.log('Selected field ID:', selectedFieldId)
    console.log('Current fields:', fields)
    console.log('Current fieldProperties:', fieldProperties)

    if (!selectedFieldId) {
      console.error('No field selected')
      return
    }

    const selectedField = fields.find(f => f.id === selectedFieldId)
    console.log('Found selected field:', selectedField)

    if (!selectedField) {
      console.error('Selected field not found:', selectedFieldId)
      console.log('All fields:', fields)
      return
    }

    // Add normalized coordinates
    if (pageInfo) {
      const normalized = normalizeCoordinates(
        {
          x: selectedField.x,
          y: selectedField.y,
          width: selectedField.width,
          height: selectedField.height,
        },
        pageInfo
      )

      properties.bboxNormX = normalized.x
      properties.bboxNormY = normalized.y
      properties.bboxNormW = normalized.width
      properties.bboxNormH = normalized.height
      properties.pageIndex = selectedField.pageIndex
    }

    console.log('Properties with coordinates:', properties)

    // Update field properties object (React detects object changes better than Map)
    const updatedProperties = { ...fieldProperties, [selectedFieldId]: properties }
    console.log('Updated field properties object:', updatedProperties)
    setFieldProperties(updatedProperties)

    console.log('=== handleFieldPropertiesSave END ===')
    console.log('State will update async, check next render')
  }

  const handleFieldDelete = () => {
    if (selectedFieldId) {
      const newFields = fields.filter(field => field.id !== selectedFieldId)

      setFieldProperties(prev => {
        const newProperties = { ...prev }
        delete newProperties[selectedFieldId]
        return newProperties
      })

      setFields(newFields)
      setSelectedFieldId(null)
    }
  }

  const handleSaveTemplate = async () => {
    if (!templateName || !file || !pageInfo) {
      alert('템플릿 이름과 파일을 먼저 설정해주세요')
      return
    }

    if (fields.length === 0) {
      alert('최소 하나 이상의 필드를 정의해주세요')
      return
    }

    // Check if all fields have properties
    const missingProperties = fields.some(field => !fieldProperties[field.id!])
    if (missingProperties) {
      alert('모든 필드의 속성을 설정해주세요')
      return
    }

    setIsSaving(true)

    try {
      // Step 1: Create template
      const createResponse = await fetch('/api/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: templateName,
          description: templateDescription,
        }),
      })

      const createResult = await createResponse.json()
      if (!createResult.ok) {
        throw new Error(createResult.error?.message || 'Template creation failed')
      }

      const templateId = createResult.data.id

      // Step 2: Upload file
      const formData = new FormData()
      formData.append('file', file)

      const uploadResponse = await fetch(`/api/templates/${templateId}/upload`, {
        method: 'POST',
        body: formData,
      })

      const uploadResult = await uploadResponse.json()
      if (!uploadResult.ok) {
        throw new Error(uploadResult.error?.message || 'File upload failed')
      }

      // Step 3: Create version with fields
      const fieldsArray = Object.values(fieldProperties)
      const versionResponse = await fetch(`/api/templates/${templateId}/versions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: '1.0.0',
          description: 'Initial version',
          fields: fieldsArray,
        }),
      })

      const versionResult = await versionResponse.json()
      if (!versionResult.ok) {
        throw new Error(versionResult.error?.message || 'Version creation failed')
      }

      alert('템플릿이 성공적으로 생성되었습니다!')
      router.push('/templates')
    } catch (error) {
      console.error('Error saving template:', error)
      alert(`템플릿 저장 실패: ${error instanceof Error ? error.message : 'Unknown error'}`)
    } finally {
      setIsSaving(false)
    }
  }

  // 현재 페이지의 필드만 가져오기 (속성이 있는 필드도 포함)
  const currentPageFields = fields.filter(f => f.pageIndex === currentPage - 1)

  // 선택된 필드 찾기
  const selectedField = fields.find(f => f.id === selectedFieldId)
  const selectedFieldProperties = selectedFieldId ? fieldProperties[selectedFieldId] : null

  // Debug effect
  useEffect(() => {
    console.log('=== State Update (useEffect) ===')
    console.log('Fields:', fields)
    console.log('Field Properties:', fieldProperties)
    console.log('Selected Field ID:', selectedFieldId)
    console.log('Field Properties keys:', Object.keys(fieldProperties))
    console.log('Field Properties values:', Object.values(fieldProperties))
    console.log('================================')
  }, [fields, fieldProperties, selectedFieldId])

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between py-4">
            <h1 className="text-2xl font-bold text-gray-900">새 템플릿 만들기</h1>
            <div className="flex space-x-4">
              <button
                onClick={() => router.push('/templates')}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
              >
                취소
              </button>
              <button
                onClick={handleSaveTemplate}
                disabled={isSaving}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                {isSaving ? '저장 중...' : '템플릿 저장'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Template Info */}
        <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">템플릿 정보</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                템플릿 이름 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="예: 신청서 양식"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                설명
              </label>
              <input
                type="text"
                value={templateDescription}
                onChange={(e) => setTemplateDescription(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="템플릿에 대한 간단한 설명"
              />
            </div>
          </div>
        </div>

        {/* File Upload */}
        <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">기준 양식 업로드</h2>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,image/*"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 border-2 border-dashed border-gray-300 rounded-lg text-gray-600 hover:border-gray-400 hover:text-gray-700"
          >
            {file ? file.name : 'PDF 또는 이미지 파일 선택'}
          </button>
        </div>

        {/* Editor Area */}
        {file && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* PDF Viewer and Field Drawer */}
            <div className="lg:col-span-2">
              <div className="bg-white rounded-lg shadow-sm p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-semibold">필드 정의</h2>
                  <div className="flex items-center space-x-4">
                    <button
                      onClick={() => setIsDrawingMode(!isDrawingMode)}
                      className={`px-4 py-2 rounded-md ${
                        isDrawingMode
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                      }`}
                    >
                      {isDrawingMode ? '그리기 모드' : '선택 모드'}
                    </button>
                    {totalPages > 1 && (
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                          disabled={currentPage === 1}
                          className="p-1 rounded hover:bg-gray-100 disabled:opacity-50"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                          </svg>
                        </button>
                        <span className="text-sm">
                          {currentPage} / {totalPages}
                        </span>
                        <button
                          onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                          disabled={currentPage === totalPages}
                          className="p-1 rounded hover:bg-gray-100 disabled:opacity-50"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                          </svg>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="relative overflow-hidden">
                  <PDFViewer
                    file={file}
                    pageNumber={currentPage}
                    onPageLoad={handlePageLoad}
                    onDocumentLoad={setTotalPages}
                    className="border border-gray-200 rounded"
                  />
                  {pageInfo && (
                    <div
                      className="absolute top-0 left-0 pointer-events-none"
                      style={{
                        zIndex: 10,
                        width: pageInfo.width,
                        height: pageInfo.height
                      }}
                    >
                      <div className="pointer-events-auto">
                        <FieldDrawer
                          width={pageInfo.width}
                          height={pageInfo.height}
                          fields={currentPageFields}
                          selectedFieldId={selectedFieldId}
                          onFieldsChange={handleFieldsChange}
                          onFieldSelect={handleFieldSelect}
                          isDrawing={isDrawingMode}
                          pageIndex={currentPage - 1}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Field Properties Panel */}
            <div className="lg:col-span-1">
              <FieldPropertiesPanel
                field={selectedFieldProperties}
                fieldDrawing={selectedField}
                onSave={handleFieldPropertiesSave}
                onDelete={handleFieldDelete}
              />

              {/* Field List */}
              <div className="mt-6 bg-white rounded-lg shadow-sm p-6">
                <h3 className="text-lg font-semibold mb-4">필드 목록</h3>
                {fields.length === 0 ? (
                  <p className="text-gray-500 text-sm">정의된 필드가 없습니다</p>
                ) : (
                  <ul className="space-y-2">
                    {fields.map((field, index) => {
                      const props = field.id ? fieldProperties[field.id] : null
                      return (
                        <li
                          key={field.id || index}
                          onClick={() => {
                            if (field.id) {
                              setSelectedFieldId(field.id)
                              // 필드가 있는 페이지로 이동
                              if (field.pageIndex !== currentPage - 1) {
                                setCurrentPage(field.pageIndex + 1)
                              }
                            }
                          }}
                          className={`p-3 rounded-md cursor-pointer transition-colors ${
                            selectedFieldId === field.id
                              ? 'bg-blue-50 border border-blue-300'
                              : 'bg-gray-50 hover:bg-gray-100'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="font-medium text-sm">
                                {props?.label || `Field ${index + 1}`}
                              </p>
                              <p className="text-xs text-gray-500">
                                {props?.name || 'Not configured'}
                                {props?.required && (
                                  <span className="ml-1 text-red-500">*</span>
                                )}
                              </p>
                              {props?.type && (
                                <p className="text-xs text-gray-400 mt-1">
                                  Type: {props.type}
                                </p>
                              )}
                            </div>
                            <span className="text-xs text-gray-400">
                              Page {field.pageIndex + 1}
                            </span>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}