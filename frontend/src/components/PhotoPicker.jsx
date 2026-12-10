import { Camera, FolderOpen, RefreshCw, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from './ui'

/**
 * Empty: a drop zone with "Take or upload a photo" (on phones the button opens the camera or photos).
 * With a photo: `children` renders it (plain image or attention view) with Change / Remove.
 */
export default function PhotoPicker({ hasPhoto, onFile, onClear, children, disabled = false, label = 'Take or upload a photo' }) {
  const inputRef = useRef(null)
  const [dragging, setDragging] = useState(false)

  function pick(files) {
    const file = files?.[0]
    if (file) onFile(file)
    if (inputRef.current) inputRef.current.value = '' // choosing the same file again still fires
  }

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="image/*"
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(e) => pick(e.target.files)}
    />
  )

  if (hasPhoto) {
    return (
      <div className="space-y-3">
        <div className="overflow-hidden rounded-card border border-hairline bg-raised">{children}</div>
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => inputRef.current?.click()} disabled={disabled}>
            <RefreshCw className="size-4" strokeWidth={1.75} aria-hidden="true" />
            Change
          </Button>
          <Button className="flex-1" onClick={onClear} disabled={disabled}>
            <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
            Remove
          </Button>
        </div>
        {input}
      </div>
    )
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        pick(e.dataTransfer.files)
      }}
      className={`grid justify-items-center gap-4 rounded-card border-2 border-dashed px-5 py-10 text-center transition-colors duration-150 sm:py-14 ${
        dragging ? 'border-link bg-accent-soft' : 'border-accent bg-accent-soft/40'
      }`}
    >
      <span className="grid size-16 place-items-center rounded-full bg-accent text-on-accent shadow-peach">
        <Camera className="size-7" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <p className="text-xl font-semibold">Drop a photo here</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button variant="primary" onClick={() => inputRef.current?.click()} disabled={disabled}>
          <Camera className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          {label}
        </Button>
        <Button className="hidden sm:inline-flex" onClick={() => inputRef.current?.click()} disabled={disabled}>
          <FolderOpen className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          Choose a file
        </Button>
      </div>
      <p className="font-mono text-xs uppercase tracking-[0.08em] text-ink-3">JPG, PNG or WebP · <span className="whitespace-nowrap">up to 10 MB</span></p>
      {input}
    </div>
  )
}
