import { Camera, FolderOpen, Image as ImageIcon, RefreshCw, X } from 'lucide-react'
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
        <div className="relative overflow-hidden rounded-media bg-raised">
          {children}
          <button
            type="button"
            onClick={onClear}
            disabled={disabled}
            aria-label="Remove photo"
            className="absolute top-2 right-2 grid size-10 place-items-center rounded-control bg-ink/70 text-white transition-colors duration-150 hover:bg-ink disabled:opacity-50"
          >
            <X className="size-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <Button className="w-full" onClick={() => inputRef.current?.click()} disabled={disabled}>
          <RefreshCw strokeWidth={1.75} aria-hidden="true" />
          Change photo
        </Button>
        {input}
      </div>
    )
  }

  return (
    <div className="space-y-3">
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
        className={`grid min-h-52 place-items-center content-center gap-2 rounded-media border border-dashed px-5 py-8 text-center transition-colors duration-150 sm:min-h-64 ${
          dragging ? 'border-accent bg-accent-soft' : 'border-control bg-raised'
        }`}
      >
        <ImageIcon className="size-7 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
        <p className="text-ink-2">
          <span className="hidden sm:inline">Drop a photo here</span>
          <span className="sm:hidden">No photo yet</span>
        </p>
        <p className="text-xs text-ink-3">
          JPG, PNG or WebP · <span className="whitespace-nowrap">up to 10 MB</span>
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Button className="w-full !px-3 text-sm whitespace-nowrap" onClick={() => inputRef.current?.click()} disabled={disabled}>
          <FolderOpen strokeWidth={1.75} aria-hidden="true" />
          Gallery
        </Button>
        <Button className="w-full !px-3 text-sm whitespace-nowrap" onClick={() => inputRef.current?.click()} disabled={disabled} aria-label={label}>
          <Camera strokeWidth={1.75} aria-hidden="true" />
          Take a photo
        </Button>
      </div>
      {input}
    </div>
  )
}
