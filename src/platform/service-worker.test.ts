/// <reference types="node" />
// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'
import { MODEL_RESOURCE_CACHE_NAME } from './model-runtime/model-resource-loader'

describe('网站离线缓存升级', () => {
  it('只缓存注册目录下的入口和静态资源，忽略同一 IP 下的其他项目', () => {
    const origin = 'https://example.test'
    const respondWith = vi.fn()
    type FetchEvent = { request: { method: string; url: string }; respondWith: typeof respondWith }
    const listeners = new Map<string, (event: FetchEvent) => void>()
    runInNewContext(readFileSync(resolve('public/sw.js'), 'utf8'), {
      URL,
      self: {
        registration: { scope: origin + '/tl/' },
        addEventListener: (name: string, listener: (event: FetchEvent) => void) => {
          listeners.set(name, listener)
        },
      },
      caches: { match: () => Promise.resolve(undefined) },
      fetch: async () => ({ ok: false }),
    })
    const request = (path: string) => listeners.get('fetch')!({
      request: { method: 'GET', url: new URL(path, origin).href }, respondWith,
    })
    request('/tl/?lab=cache')
    request('/tl/assets/main.js')
    expect(respondWith).toHaveBeenCalledTimes(2)
    request('/')
    request('/threema/index.html')
    request('https://another.test/tl/assets/main.js')
    expect(respondWith).toHaveBeenCalledTimes(2)
  })

  it('只清理旧页面缓存，保留已下载模型、当前页面和其他应用缓存', async () => {
    const currentCache = 'transformer-layerscape-v1'
    const oldPageCache = 'transformer-layerscape-v0'
    const oldModelCache = 'transformer-layerscape-model-v1-older-revision'
    const names = new Set([
      currentCache,
      oldPageCache,
      MODEL_RESOURCE_CACHE_NAME,
      oldModelCache,
      'another-app-cache',
      'transformer-layerscape-v1-backup',
    ])
    const deleteCache = vi.fn(async (name: string) => names.delete(name))
    const claim = vi.fn(async () => {})
    type ActivationEvent = { waitUntil: (promise: Promise<unknown>) => void }
    const listeners = new Map<string, (event: ActivationEvent) => void>()
    runInNewContext(readFileSync(resolve('public/sw.js'), 'utf8'), {
      self: {
        addEventListener: (name: string, listener: (event: ActivationEvent) => void) => {
          listeners.set(name, listener)
        },
        clients: { claim },
      },
      caches: { keys: async () => [...names], delete: deleteCache },
    })

    let activation: Promise<unknown> | undefined
    listeners.get('activate')!({ waitUntil: (promise) => { activation = promise } })
    expect(activation).toBeDefined()
    await activation

    expect(deleteCache).toHaveBeenCalledExactlyOnceWith(oldPageCache)
    expect(names).toEqual(new Set([
      currentCache,
      MODEL_RESOURCE_CACHE_NAME,
      oldModelCache,
      'another-app-cache',
      'transformer-layerscape-v1-backup',
    ]))
    expect(claim).toHaveBeenCalledOnce()
  })
})
