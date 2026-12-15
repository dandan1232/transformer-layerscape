// Regenerate the six Mandarin narration tracks locally with Node 22.20+:
//   node scripts/lab-voice.mjs [path-to-ffmpeg]
// Place these files (without their directory prefixes) in .cache/lab-voice:
//   onnx/model_quantized.onnx, voices/zf_xiaobei.bin, tokenizer.json
//   https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231
//   lexicon-zh.txt
//   https://huggingface.co/csukuangfj/kokoro-multi-lang-v1_0/tree/f7b96bb6bef5c5da4d3aa4f4e0498fbbf62dc78b
// Model: https://huggingface.co/hexgrad/Kokoro-82M (Apache-2.0).
// Only the synthesized MP3s are published. No model or dictionary is bundled.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import * as ort from 'onnxruntime-node'
import { narrationLine } from '../src/features/lab/narration.ts'

function asset(name, hash) {
  const data = readFileSync(`.cache/lab-voice/${name}`)
  if (createHash('sha256').update(data).digest('hex') !== hash) throw new Error(`Check ${name}`)
  return data
}

const model = asset('model_quantized.onnx', 'fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478')
const voice = asset('zf_xiaobei.bin', '5dde6e1c9c4f12c8b327bc29c0cee361a23b52b952c04636858ba637ec66e640')
const tokenizer = asset('tokenizer.json', '77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34')
const dictionary = asset('lexicon-zh.txt', '902bc2d20ac7c449c5ecbbbb23c89d12119c03ed5b8ed27f114f0260c9e35229')
const { vocab } = JSON.parse(tokenizer).model
const lexicon = new Map(dictionary.toString().trim().split(/\r?\n/).map((line) => {
  const [word, ...phonemes] = line.split(' ')
  return [word, phonemes.join('')]
}))
const segmenter = new Intl.Segmenter('zh', { granularity: 'word' })
const punctuation = { '。': '.', '，': ',', '？': '?' }
lexicon.set('差', 'ꭧʰa→')
lexicon.set('长', 'ꭧʰa↗ŋ')
lexicon.set('中', 'ꭧʊ↘ŋ')

function tokenize(text) {
  let phonemes = ''
  for (const { segment } of segmenter.segment(text)) {
    if (punctuation[segment]) phonemes = phonemes.trimEnd() + punctuation[segment]
    else {
      const word = lexicon.get(segment) ?? Array.from(segment, (char) => lexicon.get(char)).join('')
      if (!word) throw new Error(`Unknown word: ${segment}`)
      phonemes += word
    }
    phonemes += ' '
  }
  return Array.from('$' + phonemes.trim() + '$', (p) => BigInt(vocab[p]))
}

const session = await ort.InferenceSession.create(model, { intraOpNumThreads: 2, interOpNumThreads: 1 })
const rate = 24_000
const styles = new Float32Array(voice.buffer, voice.byteOffset, voice.length / 4)
async function speak(text) {
  const ids = tokenize(text)
  const offset = (ids.length - 2) * 256
  const input_ids = new ort.Tensor('int64', ids, [1, ids.length])
  const style = new ort.Tensor('float32', styles.subarray(offset, offset + 256), [1, 256])
  let tempo = text.length >= 20 ? 1.2 : 1.06
  for (let tries = 0; tries < 4; tries++) {
    const speed = new ort.Tensor('float32', [tempo], [1])
    const { waveform } = await session.run({ input_ids, style, speed })
    const length = waveform.data.length / rate
    if (length <= 5.7) return waveform.data
    tempo *= length / 5.4
  }
  throw new Error(`Line too long: ${text}`)
}

mkdirSync('public/lab-voice', { recursive: true })
const topics = ['space', 'anatomy', 'compare', 'writing', 'cache', 'studio']
for (const topic of process.argv.length > 3 ? process.argv.slice(3) : topics) {
  if (!topics.includes(topic)) throw new Error('Unknown topic')
  const master = new Float32Array(rate * 90)
  for (let t = 0; t < 90; t += 6) {
    const text = narrationLine(topic, t, 90)
    const samples = await speak(text)
    console.log(topic, t, (samples.length / rate).toFixed(2), text)
    master.set(samples, t * rate + 2400)
  }
  const { status, stdout, stderr } = spawnSync(process.argv[2] ?? 'ffmpeg', [
    '-loglevel', 'error', '-f', 'f32le', '-ar', String(rate), '-ac', '1', '-i', '-',
    '-c:a', 'libmp3lame', '-b:a', '40k', '-ar', '22050', '-f', 'mp3', '-',
  ], { input: master })
  if (status !== 0) throw new Error(stderr?.toString() || 'Check ffmpeg')
  writeFileSync(`public/lab-voice/${topic}.mp3`, stdout)
}
await session.release()
