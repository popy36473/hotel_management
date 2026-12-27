import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'

interface DialogProps {
  title: string
  onClose: () => void
  children: ReactNode
  className?: string
  onStep?: (direction: number) => void
}

export function Dialog({ title, children, onClose, className = '', onStep }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const { t } = useTranslation()

  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className={`dialog ${className}`}
      aria-label={title}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') onStep?.(1)
        if (event.key === 'ArrowLeft') onStep?.(-1)
      }}
    >
      <div className="dialog-surface">
        <button type="button" className="icon-button dialog-close" aria-label={t('common.close')} onClick={onClose}>
          <X size={21} aria-hidden="true" />
        </button>
        {children}
      </div>
    </dialog>
  )
}
