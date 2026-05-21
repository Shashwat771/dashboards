'use client'

import { useCallback, useState, RefObject } from 'react'

interface CopyChartButtonProps {
  targetRef: RefObject<HTMLDivElement | null>
  label?: string
  className?: string
}

/**
 * Downloads the chart node as an SVG file.
 *
 * Strategy:
 *  1. Capture the chart node (canvas + overlays) with html2canvas.
 *  2. Convert the resulting bitmap to a PNG data URL.
 *  3. Embed it inside an <image> element of a real SVG document,
 *     keeping width/height equal to the captured pixels so the
 *     output stays crisp.
 *  4. Trigger a download as `chart.svg`.
 *
 * The file is a valid `.svg` image that opens in any browser, vector
 * editor (Illustrator, Figma, Inkscape) and document tool.
 */
export function CopyChartButton({
  targetRef,
  label = 'Download SVG',
  className = '',
}: CopyChartButtonProps) {
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  const handleDownload = useCallback(async () => {
    const node = targetRef.current
    if (!node || busy) return

    setBusy(true)
    try {
      const html2canvas = (await import('html2canvas')).default
      const canvas = await html2canvas(node, {
        scale: 2,
        backgroundColor: null,
        useCORS: true,
        logging: false,
      })

      const pngDataUrl = canvas.toDataURL('image/png')
      const w = canvas.width
      const h = canvas.height

      const svg = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <image width="${w}" height="${h}" xlink:href="${pngDataUrl}"/>
</svg>`

      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'chart.svg'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      // Revoke after a tick so browsers fully consume the link
      setTimeout(() => URL.revokeObjectURL(url), 1000)

      setDone(true)
      setTimeout(() => setDone(false), 2000)
    } catch (err) {
      console.error('Download SVG failed', err)
    } finally {
      setBusy(false)
    }
  }, [targetRef, busy])

  return (
    <button
      type="button"
      data-testid="download-chart-svg-button"
      onClick={handleDownload}
      disabled={busy}
      title="Download chart as SVG"
      className={`bg-[rgba(91,141,238,0.1)] border border-[rgba(91,141,238,0.22)] text-[var(--c1)] rounded-[var(--radius)] px-[10px] py-[5px] font-sans text-[10px] font-medium cursor-pointer transition-all flex items-center gap-[5px] whitespace-nowrap hover:bg-[rgba(91,141,238,0.16)] hover:border-[rgba(91,141,238,0.4)] disabled:opacity-60 disabled:cursor-wait ${className}`}
    >
      {done ? '✓ Saved!' : busy ? '…' : `↓ ${label}`}
    </button>
  )
}
