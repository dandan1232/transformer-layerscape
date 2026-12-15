import { Aperture, Boxes, Clapperboard, FlaskConical, GitCompareArrows, MemoryStick, PenLine, X } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FeatureErrorBoundary } from '../../components/FeatureErrorBoundary'
import { AnatomyLab } from './AnatomyLab'
import { CacheLab } from './CacheLab'
import { CompareLab } from './CompareLab'
import { SpaceLab } from './SpaceLab'
import { StudioLab } from './StudioLab'
import { WritingLab } from './WritingLab'
import { topicNames, type LabProps, type LabTopic } from './types'
import './lab.css'

const labs = {
  space: [Aperture, SpaceLab],
  anatomy: [Boxes, AnatomyLab],
  compare: [GitCompareArrows, CompareLab],
  writing: [PenLine, WritingLab],
  cache: [MemoryStick, CacheLab],
  studio: [Clapperboard, StudioLab],
} as const

export default function LabDialog({ onClose, ...props }: LabProps & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [topic, setTopic] = useState<LabTopic>('space')
  const [, Experiment] = labs[topic]
  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])

  return createPortal(
    <dialog className="lab" ref={dialog} aria-label="实验室" onCancel={onClose}>
      <header className="lab-header">
        <h2><FlaskConical size={20} /> 实验室</h2>
        <nav aria-label="实验主题">
          {(Object.keys(labs) as LabTopic[]).map(id => {
            const [Icon] = labs[id]
            return (
              <button key={id} id={`lab-${id}`} type="button" aria-pressed={id === topic}
                onClick={() => setTopic(id)}>
                <Icon size={17} aria-hidden="true" />{topicNames[id]}
              </button>
            )
          })}
        </nav>
        <button type="button" aria-label="关闭实验室" onClick={onClose}><X size={21} /></button>
      </header>
      <FeatureErrorBoundary key={topic} featureName={topicNames[topic]} panelId="lab-panel"
        labelledBy={`lab-${topic}`} panelClassName="lab-body" description="可以切换其他实验，或关闭实验室回到课程。">
        <Experiment {...props} />
      </FeatureErrorBoundary>
    </dialog>,
    document.body,
  )
}
