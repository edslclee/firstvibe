'use client'

import React, { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { templateFieldSchema, TemplateFieldInput } from '@/lib/validation/template-schemas'
import { FieldDrawingData } from '@/types/template'

interface FieldPropertiesPanelProps {
  field: TemplateFieldInput | null
  fieldDrawing: FieldDrawingData | null
  onSave: (field: TemplateFieldInput) => void
  onDelete: () => void
}

const fieldTypes = [
  { value: 'text', label: '텍스트' },
  { value: 'multiline_text', label: '여러 줄 텍스트' },
  { value: 'date', label: '날짜' },
  { value: 'number', label: '숫자' },
  { value: 'currency', label: '금액' },
  { value: 'phone', label: '전화번호' },
  { value: 'email', label: '이메일' },
  { value: 'id', label: 'ID/주민번호' },
  { value: 'enum', label: '선택 목록' },
  { value: 'checkbox', label: '체크박스' },
  { value: 'signature', label: '서명' },
  { value: 'image', label: '이미지' },
  { value: 'handwritten', label: '수기 입력' },
]

export default function FieldPropertiesPanel({
  field,
  fieldDrawing,
  onSave,
  onDelete,
}: FieldPropertiesPanelProps) {
  const [isSaved, setIsSaved] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<TemplateFieldInput>({
    resolver: zodResolver(templateFieldSchema),
    defaultValues: field || {
      name: '',
      label: '',
      type: 'text',
      required: false,
      pageIndex: 0,
      priority: 0,
    },
  })

  const selectedType = watch('type')

  useEffect(() => {
    setIsSaved(false) // Reset saved state when field changes
    if (field) {
      reset(field)
    } else if (fieldDrawing) {
      // 새로 그린 필드의 경우 기본값 설정
      reset({
        name: '',
        label: '',
        type: 'text',
        required: false,
        pageIndex: fieldDrawing.pageIndex,
        priority: 0,
      })
    }
  }, [field, fieldDrawing, reset])

  const onSubmit = (data: TemplateFieldInput) => {
    console.log('FieldPropertiesPanel onSubmit called with:', data)
    console.log('Form errors:', errors)

    // Clean up empty numeric fields
    const cleanData: any = { ...data }

    // Convert empty strings to undefined for optional numeric fields
    if (cleanData.minLength === '' || cleanData.minLength === null) {
      delete cleanData.minLength
    }
    if (cleanData.maxLength === '' || cleanData.maxLength === null) {
      delete cleanData.maxLength
    }
    if (cleanData.priority === '' || cleanData.priority === null) {
      cleanData.priority = 0
    }

    // Ensure required field is properly set
    cleanData.required = cleanData.required || false

    console.log('Submitting cleaned data:', cleanData)

    // Save the field properties
    onSave(cleanData as TemplateFieldInput)

    // Show success feedback
    setIsSaved(true)

    // Hide feedback after 2 seconds
    setTimeout(() => {
      setIsSaved(false)
    }, 2000)
  }

  if (!field && !fieldDrawing) {
    return (
      <div className="p-6 bg-gray-50 rounded-lg">
        <p className="text-gray-500 text-center">필드를 선택하거나 그려주세요</p>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200">
      <div className="p-6">
        <h3 className="text-lg font-semibold mb-4">필드 속성</h3>

        <form
          onSubmit={(e) => {
            console.log('Form submit event triggered')
            handleSubmit(onSubmit, (errors) => {
              console.error('Form validation errors:', errors)
            })(e)
          }}
          className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              필드 이름 <span className="text-red-500">*</span>
            </label>
            <input
              {...register('name')}
              type="text"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="예: customer_name"
            />
            {errors.name && (
              <p className="mt-1 text-sm text-red-600">{errors.name.message}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              표시 라벨 <span className="text-red-500">*</span>
            </label>
            <input
              {...register('label')}
              type="text"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="예: 고객명"
            />
            {errors.label && (
              <p className="mt-1 text-sm text-red-600">{errors.label.message}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              필드 타입 <span className="text-red-500">*</span>
            </label>
            <select
              {...register('type')}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {fieldTypes.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between">
            <label htmlFor="required" className="text-sm text-gray-700">
              필수 필드
            </label>
            <input
              {...register('required')}
              type="checkbox"
              id="required"
              className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
            />
          </div>

          {/* Type-specific fields */}
          {(selectedType === 'text' || selectedType === 'multiline_text') && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  정규식 패턴
                </label>
                <input
                  {...register('regex')}
                  type="text"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="예: ^[A-Za-z]+$"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    최소 길이
                  </label>
                  <input
                    {...register('minLength', {
                      setValueAs: (v) => v === '' ? undefined : parseInt(v, 10)
                    })}
                    type="number"
                    min="0"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    최대 길이
                  </label>
                  <input
                    {...register('maxLength', {
                      setValueAs: (v) => v === '' ? undefined : parseInt(v, 10)
                    })}
                    type="number"
                    min="0"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </>
          )}

          {selectedType === 'enum' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                선택 옵션 (쉼표로 구분)
              </label>
              <textarea
                {...register('enumValues', {
                  setValueAs: (v) => v ? v.split(',').map((s: string) => s.trim()) : undefined,
                })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                rows={3}
                placeholder="옵션1, 옵션2, 옵션3"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              도움말
            </label>
            <textarea
              {...register('hint')}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              rows={2}
              placeholder="이 필드에 대한 설명이나 입력 예시"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              우선순위
            </label>
            <input
              {...register('priority', {
                setValueAs: (v) => v === '' ? 0 : parseInt(v, 10)
              })}
              type="number"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="0"
            />
          </div>

          {/* Coordinate info (read-only) */}
          {fieldDrawing && (
            <div className="bg-gray-50 p-3 rounded-md">
              <p className="text-sm text-gray-600">
                좌표: ({Math.round(fieldDrawing.x)}, {Math.round(fieldDrawing.y)})
              </p>
              <p className="text-sm text-gray-600">
                크기: {Math.round(fieldDrawing.width)} × {Math.round(fieldDrawing.height)}
              </p>
              <p className="text-sm text-gray-600">
                페이지: {fieldDrawing.pageIndex + 1}
              </p>
            </div>
          )}

          <div className="flex space-x-3 pt-4">
            <button
              type="submit"
              disabled={isSubmitting}
              onClick={() => console.log('Save button clicked')}
              className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition-colors relative disabled:opacity-50"
            >
              {isSubmitting ? '저장 중...' : isSaved ? '✓ 저장됨' : '저장'}
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="px-4 py-2 border border-red-300 text-red-600 rounded-md hover:bg-red-50 transition-colors"
            >
              삭제
            </button>
          </div>

          {isSaved && (
            <div className="mt-2 text-sm text-green-600 text-center">
              필드 속성이 저장되었습니다
            </div>
          )}
        </form>
      </div>
    </div>
  )
}