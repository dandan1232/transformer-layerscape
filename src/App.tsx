import { useEffect, useState } from 'react'
import { PresetTraceAdapter } from './adapters/preset/preset-trace-adapter'
import { AppShell } from './app/AppShell'
import { coreLesson } from './content/lessons/core-lesson'
import { validateLesson } from './domain/lesson/lesson-validator'
import { decodeSamplingShare } from './features/share/sampling-share'
import { readInitialUrlState } from './hooks/use-url-state'
import { explorerStore } from './store/explorer-store'
import { createExplorerPersistenceController } from './store/explorer-persistence'
import { createPlaybackController } from './store/playback-controller'

const presetTraceAdapter = new PresetTraceAdapter()

function App() {
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [initialUrl] = useState(readInitialUrlState)

  useEffect(() => {
    const abortController = new AbortController()
    const playbackController = createPlaybackController(explorerStore)
    const persistenceController = createExplorerPersistenceController(explorerStore)
    const requestId = explorerStore.getState().beginTraceLoad()

    void presetTraceAdapter
      .load({ signal: abortController.signal })
      .then((trace) => {
        if (
          abortController.signal.aborted ||
          explorerStore.getState().traceRequestId !== requestId
        ) {
          return
        }
        validateLesson(coreLesson, trace)
        explorerStore.getState().finishTraceLoad(requestId, trace)
        persistenceController.restoreProgress()
        if (initialUrl.mode) {
          explorerStore.getState().setMode(initialUrl.mode)
        }
        if (initialUrl.step !== undefined) {
          explorerStore.getState().goToStep(initialUrl.step)
          if (initialUrl.sampling && trace.steps[initialUrl.step]?.operation === 'sample-token') {
            const settings = decodeSamplingShare(initialUrl.sampling, trace)
            if (settings) {
              explorerStore.getState().setSamplingSettings(settings)
              explorerStore.getState().setView('2d')
            }
          }
        }
      })
      .catch((error: unknown) => {
        if (abortController.signal.aborted) return
        const message =
          error instanceof Error ? error.message : '预置模型轨迹加载失败。'
        explorerStore.getState().failTraceLoad(requestId, message)
        persistenceController.enableSaving()
      })

    return () => {
      abortController.abort()
      explorerStore.getState().cancelTraceLoad(requestId)
      playbackController.dispose()
      persistenceController.dispose()
    }
  }, [loadAttempt, initialUrl])

  return (
    <AppShell
      store={explorerStore}
      initialLab={initialUrl.lab}
      onRetryTrace={() => setLoadAttempt((attempt) => attempt + 1)}
    />
  )
}

export default App
