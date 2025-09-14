'use client'

import React, { useState, useRef, useEffect } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'
import 'react-pdf/dist/esm/Page/AnnotationLayer.css'
import 'react-pdf/dist/esm/Page/TextLayer.css'

// Configure PDF.js worker
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.js`

interface PDFViewerProps {
  file: File | string | null
  onPageLoad?: (pageInfo: { width: number; height: number; pageNumber: number }) => void
  onDocumentLoad?: (numPages: number) => void
  className?: string
  pageNumber?: number
  scale?: number
}

export default function PDFViewer({
  file,
  onPageLoad,
  onDocumentLoad,
  className = '',
  pageNumber = 1,
  scale = 1.0,
}: PDFViewerProps) {
  const [numPages, setNumPages] = useState<number | null>(null)
  const [pageLoaded, setPageLoaded] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  function onDocumentLoadSuccess({ numPages }: { numPages: number }) {
    setNumPages(numPages)
    setPageLoaded(false)
    onDocumentLoad?.(numPages)
  }

  function onPageLoadSuccess(page: any) {
    const { width, height } = page
    setPageLoaded(true)
    onPageLoad?.({ width, height, pageNumber })
  }

  if (!file) {
    return (
      <div className={`flex items-center justify-center bg-gray-50 ${className}`}>
        <div className="text-center p-8">
          <svg
            className="mx-auto h-12 w-12 text-gray-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
            />
          </svg>
          <p className="mt-2 text-sm text-gray-500">PDF 파일을 업로드해주세요</p>
        </div>
      </div>
    )
  }

  return (
    <div ref={containerRef} className={`pdf-viewer ${className}`}>
      <Document
        file={file}
        onLoadSuccess={onDocumentLoadSuccess}
        loading={
          <div className="flex items-center justify-center p-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          </div>
        }
        error={
          <div className="flex items-center justify-center p-8">
            <div className="text-red-600">PDF 로드 실패</div>
          </div>
        }
      >
        <Page
          pageNumber={pageNumber}
          scale={scale}
          onLoadSuccess={onPageLoadSuccess}
          renderTextLayer={false}
          renderAnnotationLayer={false}
        />
      </Document>

      {numPages && (
        <div className="mt-4 text-center text-sm text-gray-600">
          페이지 {pageNumber} / {numPages}
        </div>
      )}
    </div>
  )
}