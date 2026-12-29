import { useEffect } from 'react'
import type { ExplorerStore, ExplorerStoreApi, LearningMode } from '../store/explorer-store'
import { useStore } from 'zustand'
import { encodeSamplingShare, SAMPLING_SHARE_PARAM } from '../features/share/sampling-share'
import { topicNames, type LabTopic } from '../features/lab/types'

function readLab(params: URLSearchParams): LabTopic | undefined {
  const topics = params.getAll('lab')
  if (topics.length === 1 && Object.hasOwn(topicNames, topics[0])) return topics[0] as LabTopic
}

export function createLabShareUrl(href: string, topic: LabTopic) {
  const { origin, pathname } = new URL(href)
  const url = new URL(origin + pathname)
  url.searchParams.set('lab', topic)
  return url.href
}

export function readInitialUrlState() {
  if (typeof window === 'undefined') return {}
  const params = new URLSearchParams(window.location.search)
  const result: { step?: number; mode?: LearningMode; sampling?: string; lab?: LabTopic } = {}
  const lab = readLab(params)
  if (lab) result.lab = lab
  const step = params.get('step')
  if (step !== null && /^\d+$/.test(step) && Number.isSafeInteger(Number(step))) {
    result.step = Number(step)
  }
  const mode = params.get('mode')
  if (mode === 'guided' || mode === 'explore') result.mode = mode
  const sampling = params.getAll(SAMPLING_SHARE_PARAM)
  if (sampling.length === 1 && sampling[0]) result.sampling = sampling[0]
  return result
}

function setViewParams(url: URL, step: number, mode: LearningMode) {
  url.searchParams.set('step', String(step))
  url.searchParams.set('mode', mode)
}

function samplingShareForView({ trace, traceStatus, currentStepIndex, samplingSettings }: ExplorerStore) {
  return traceStatus === 'ready' && trace?.steps[currentStepIndex]?.operation === 'sample-token'
    ? encodeSamplingShare(trace, samplingSettings)
    : null
}

export function createShareUrl(href: string, state: ExplorerStore) {
  const url = new URL(href)
  url.searchParams.delete('lab')
  if (state.traceStatus === 'ready') setViewParams(url, state.currentStepIndex, state.mode)
  const sampling = samplingShareForView(state)
  if (sampling) url.searchParams.set(SAMPLING_SHARE_PARAM, sampling)
  else url.searchParams.delete(SAMPLING_SHARE_PARAM)
  return url.href
}

export function useUrlStateSync(store: ExplorerStoreApi) {
  const currentStepIndex = useStore(store, (state) => state.currentStepIndex)
  const learningMode = useStore(store, (state) => state.mode)
  const traceStatus = useStore(store, (state) => state.traceStatus)
  const trace = useStore(store, (state) => state.trace)
  const samplingSettings = useStore(store, (state) => state.samplingSettings)

  useEffect(() => {
    if (typeof window === 'undefined' || traceStatus !== 'ready') return
    const url = new URL(window.location.href)
    if (!readLab(url.searchParams)) url.searchParams.delete('lab')
    setViewParams(url, currentStepIndex, learningMode)
    // 链接记录的是分享当时的实验。修改后从分享按钮复制新的对比。
    const sharedSampling = url.searchParams.get(SAMPLING_SHARE_PARAM)
    if (sharedSampling !== null && sharedSampling !== samplingShareForView(store.getState())) {
      url.searchParams.delete(SAMPLING_SHARE_PARAM)
    }
    if (url.href !== window.location.href) {
      window.history.replaceState(
        window.history.state,
        '',
        `${url.pathname}${url.search}${url.hash}`,
      )
    }
  }, [currentStepIndex, learningMode, traceStatus, trace, samplingSettings, store])
}
