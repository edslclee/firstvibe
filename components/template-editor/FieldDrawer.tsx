'use client'

import React, { useState, useRef, useEffect } from 'react'
import { Stage, Layer, Rect, Text, Group, Transformer } from 'react-konva'
import Konva from 'konva'
import { FieldDrawingData } from '@/types/template'

interface FieldDrawerProps {
  width: number
  height: number
  fields: FieldDrawingData[]
  selectedFieldId: string | null
  onFieldsChange: (fields: FieldDrawingData[]) => void
  onFieldSelect: (fieldId: string | null) => void
  isDrawing: boolean
  pageIndex: number
}

export default function FieldDrawer({
  width,
  height,
  fields,
  selectedFieldId,
  onFieldsChange,
  onFieldSelect,
  isDrawing,
  pageIndex,
}: FieldDrawerProps) {
  const [isMouseDown, setIsMouseDown] = useState(false)
  const [startPos, setStartPos] = useState({ x: 0, y: 0 })
  const [currentRect, setCurrentRect] = useState<FieldDrawingData | null>(null)
  const stageRef = useRef<Konva.Stage>(null)
  const transformerRef = useRef<Konva.Transformer>(null)

  // Find selected field
  const selectedField = fields.find(f => f.id === selectedFieldId)
  const selectedFieldIndex = selectedField ? fields.indexOf(selectedField) : -1

  useEffect(() => {
    // Update transformer when selection changes
    if (transformerRef.current) {
      if (selectedFieldIndex >= 0) {
        const stage = stageRef.current
        if (stage) {
          const selectedNode = stage.findOne(`.field-${selectedFieldIndex}`)
          if (selectedNode) {
            transformerRef.current.nodes([selectedNode])
          } else {
            transformerRef.current.nodes([])
          }
        }
      } else {
        transformerRef.current.nodes([])
      }
      transformerRef.current.getLayer()?.batchDraw()
    }
  }, [selectedFieldIndex])

  const handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>) => {
    // 클릭한 대상이 Stage인 경우에만 새로운 필드 그리기 시작
    const clickedOnEmpty = e.target === e.target.getStage()

    if (!isDrawing || !clickedOnEmpty) return

    const stage = e.target.getStage()
    if (!stage) return

    const pos = stage.getPointerPosition()
    if (!pos) return

    setIsMouseDown(true)
    setStartPos(pos)
    setCurrentRect({
      x: pos.x,
      y: pos.y,
      width: 0,
      height: 0,
      pageIndex,
    })
    onFieldSelect(null)
  }

  const handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (!isMouseDown || !isDrawing) return

    const stage = e.target.getStage()
    if (!stage) return

    const pos = stage.getPointerPosition()
    if (!pos) return

    setCurrentRect({
      x: Math.min(startPos.x, pos.x),
      y: Math.min(startPos.y, pos.y),
      width: Math.abs(pos.x - startPos.x),
      height: Math.abs(pos.y - startPos.y),
      pageIndex,
    })
  }

  const handleMouseUp = () => {
    if (!isMouseDown || !currentRect) return

    setIsMouseDown(false)

    // Only add field if it has a minimum size
    if (currentRect.width > 10 && currentRect.height > 10) {
      const newFields = [...fields, currentRect]
      onFieldsChange(newFields)
      // 새로 추가된 필드 선택 - ID가 부모 컴포넌트에서 생성됨
    }

    setCurrentRect(null)
  }

  const handleFieldClick = (field: FieldDrawingData, e: Konva.KonvaEventObject<MouseEvent>) => {
    e.cancelBubble = true // 이벤트 버블링 중지
    if (!isDrawing && field.id) {
      onFieldSelect(field.id)
    }
  }

  const handleFieldDragEnd = (field: FieldDrawingData, e: Konva.KonvaEventObject<DragEvent>) => {
    const node = e.target
    const updatedFields = fields.map(f => {
      if (f.id === field.id) {
        return {
          ...f,
          x: node.x(),
          y: node.y(),
        }
      }
      return f
    })
    onFieldsChange(updatedFields)
  }

  const handleTransformEnd = (field: FieldDrawingData, e: Konva.KonvaEventObject<Event>) => {
    const node = e.target
    const scaleX = node.scaleX()
    const scaleY = node.scaleY()

    // Reset scale
    node.scaleX(1)
    node.scaleY(1)

    const updatedFields = fields.map(f => {
      if (f.id === field.id) {
        return {
          ...f,
          x: node.x(),
          y: node.y(),
          width: Math.max(10, node.width() * scaleX),
          height: Math.max(10, node.height() * scaleY),
        }
      }
      return f
    })
    onFieldsChange(updatedFields)
  }

  return (
    <div className="relative">
      <Stage
        ref={stageRef}
        width={width}
        height={height}
        onMouseDown={handleMouseDown}
        onMousemove={handleMouseMove}
        onMouseup={handleMouseUp}
        style={{ cursor: isDrawing ? 'crosshair' : 'default' }}
      >
        <Layer>
          {/* Render existing fields */}
          {fields.map((field, index) => {
            const isSelected = field.id === selectedFieldId
            return (
              <Group key={field.id || `field-${index}`}>
                <Rect
                  name={`field-${index}`}
                  x={field.x}
                  y={field.y}
                  width={field.width}
                  height={field.height}
                  fill={isSelected ? 'rgba(59, 130, 246, 0.3)' : 'rgba(34, 197, 94, 0.2)'}
                  stroke={isSelected ? '#3b82f6' : '#22c55e'}
                  strokeWidth={2}
                  draggable={!isDrawing}
                  onClick={(e) => handleFieldClick(field, e)}
                  onTap={(e) => handleFieldClick(field, e)}
                  onDragEnd={(e) => handleFieldDragEnd(field, e)}
                  onTransformEnd={(e) => handleTransformEnd(field, e)}
                />
                <Text
                  x={field.x + 5}
                  y={field.y + 5}
                  text={`Field ${index + 1}`}
                  fontSize={12}
                  fill={isSelected ? '#3b82f6' : '#22c55e'}
                  listening={false}
                />
              </Group>
            )
          })}

          {/* Render current drawing rect */}
          {currentRect && (
            <Rect
              x={currentRect.x}
              y={currentRect.y}
              width={currentRect.width}
              height={currentRect.height}
              fill="rgba(59, 130, 246, 0.2)"
              stroke="#3b82f6"
              strokeWidth={2}
              dash={[5, 5]}
            />
          )}

          {/* Transformer for selected field */}
          <Transformer
            ref={transformerRef}
            boundBoxFunc={(oldBox, newBox) => {
              // Limit minimum size
              if (newBox.width < 10 || newBox.height < 10) {
                return oldBox
              }
              return newBox
            }}
            visible={!isDrawing}
          />
        </Layer>
      </Stage>
    </div>
  )
}