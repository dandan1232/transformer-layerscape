import { Check, Share2 } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { createShareUrl } from '../../hooks/use-url-state'
import type { ExplorerStoreApi } from '../../store/explorer-store'

export function ShareViewButton({ store }: { store: ExplorerStoreApi }) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  const handleShare = useCallback(() => {
    const url = createShareUrl(window.location.href, store.getState())
    navigator.clipboard?.writeText(url).then(
      () => {
        setCopied(true)
        clearTimeout(timerRef.current)
        timerRef.current = setTimeout(() => setCopied(false), 1500)
      },
      () => {},
    )
  }, [store])

  return (
    <button
      type="button"
      className="topbar__tools share-view-button"
      aria-label="复制当前视图链接"
      title="复制当前视图链接，可分享预置采样对比"
      onClick={handleShare}
    >
      {copied ? <Check size={17} aria-hidden="true" /> : <Share2 size={17} aria-hidden="true" />}
    </button>
  )
}
