import type { LabTopic } from './types'

// Each master track contains five scenes of three six-second lines.
// Shorter cuts take the first one or two lines of each scene.
const scripts: Record<LabTopic, string[][]> = {
  space: [
    [
      '每个点对应一句话中的一个词块。',
      '模型用一串数字描述它，这串数字叫向量。',
      '同一个词出现在两处，就有两个位置。',
    ],
    [
      '选定模型的一层，就能查看这一层的向量。',
      '词块经过注意力计算，会带上前文的信息。',
      '所以同一个词在不同位置，向量也可能不同。',
    ],
    [
      '主成分分析能把高维向量投影到三维空间。',
      '它会找出几个方向，让点尽量分散开。',
      '投影会丢失一些细节，就像立体物体的影子。',
    ],
    [
      '比较原始向量的方向，可以用余弦相似度。',
      '两个向量的夹角越小，这个数值就越接近一。',
      '即使向量的长度不同，方向也可能相同。',
    ],
    [
      '看哪些词块相似，别只看画面上的距离。',
      '可以对照原始向量的相似度，再看具体语境。',
      '这里的相似只反映当前模型和所选样本。',
    ],
  ],
  anatomy: [
    [
      '跟着一个词块，看看模型的一层做了什么。',
      '进入这一层时，每个位置都带着一串数字。',
      '这串数字叫向量，记录了当前位置的信息。',
    ],
    [
      '注意力让每个位置读取自己和前面的位置。',
      '每个注意力头都会给能看到的位置分配权重。',
      '权重越大，汇总时给那份内容的系数就越大。',
    ],
    [
      '残差连接把新信息加到原来的向量上。',
      '原来的向量沿着旁路，直接来到相加的位置。',
      '两路数字一一相加，向量的维度保持不变。',
    ],
    [
      '接下来，前馈网络单独加工每个位置。',
      '它先把向量展开，经过变换，再压回原来的维度。',
      '不同位置用同一套参数，算出的结果可以不同。',
    ],
    [
      '再加一次残差，这一层就把结果传了出去。',
      '下一层拿到更新后的向量，继续汇总和加工。',
      '走完所有层，模型就能给下一个词块打分。',
    ],
  ],
  compare: [
    [
      '把两句话放在一起，看看改动一处会怎样。',
      '先找出文字不同的地方，再看看相同的部分。',
      '一个词的变化，也可能影响后面的预测。',
    ],
    [
      '先按位置对齐两句话里的词块。',
      '有些词会被拆成几块，位置也就跟着变了。',
      '比较之前，先确认两边对应的是哪段文字。',
    ],
    [
      '逐层比较同一位置，看看差异怎样传递。',
      '读到改动的地方，模型接收的信息就变了。',
      '后面的位置能读到前文，也可能跟着变化。',
    ],
    [
      '再看同一个候选词块，在两边的概率有多大。',
      '概率越高，模型就越倾向于这样接下去。',
      '即使第一名没变，其他候选的概率也可能变。',
    ],
    [
      '这一处改动，影响了哪些位置和候选词块？',
      '换一组句子试试，看变化的方向是否一致。',
      '只看两句话，还不能推出所有句子都这样。',
    ],
  ],
  writing: [
    [
      '模型接着写之前，先读一遍已有的内容。',
      '这段内容叫上下文，会被拆成一串词块。',
      '最后一个位置汇集了前文的信息。',
    ],
    [
      '模型给可能接在后面的词块分配概率。',
      '分数经过换算，就得到每个候选的概率。',
      '温度越低，概率越集中在高分候选上。',
    ],
    [
      '按概率抽取一个词块，就像从袋子里抽签。',
      '概率越大，就像它在袋子里的签越多。',
      '只要还有其他选择，第一名就不一定会中。',
    ],
    [
      '抽到的词块会接在原文的末尾。',
      '一个词块可能是一个词，也可能只是词的一部分。',
      '刚才写出的内容，也成了下一轮的上下文。',
    ],
    [
      '模型根据更新后的上下文，再预测下一个词块。',
      '每一轮的选择，都可能改变后面的走向。',
      '这样一次接上一小段，句子就慢慢写出来了。',
    ],
  ],
  cache: [
    [
      '每写出一个新词块，下一轮都要参考前文。',
      '前文越来越长，能参考的位置也越来越多。',
      '前面的位置看不到后来才出现的词块。',
    ],
    [
      '如果每轮都从头计算，前文就要反复处理。',
      '同样的开头，在同一层会算出相同的键和值。',
      '键用来匹配查询，值提供要取回的内容。',
    ],
    [
      '键值缓存把每一层算过的键和值保存起来。',
      '第一次读完整段输入时，就可以建立缓存。',
      '后面每来一个词块，再把新的键和值存进去。',
    ],
    [
      '有了缓存，新位置就能直接读取过去的键和值。',
      '它仍然要用自己的查询，和之前的键做匹配。',
      '省下来的是给旧位置重复计算的工作。',
    ],
    [
      '缓存省下了计算时间，也占用了额外的内存。',
      '保留的词块越多，要存的键和值就越多。',
      '模型的层数和每个数字的大小，也会影响占用。',
    ],
  ],
  studio: [
    [
      '我是输入里的最后一个词块，跟我进入模型吧。',
      '模型把我变成一串数字，这就是我的向量。',
      '加上位置信息，模型就能区分我出现在哪里。',
    ],
    [
      '通过注意力，我能读取自己和前面的词块。',
      '每个注意力头都有一套分配权重的办法。',
      '它按权重汇总内容，把前文的信息带给我。',
    ],
    [
      '前馈网络加工我的向量，残差连接把结果加回来。',
      '每个位置都会经历这样的加工。',
      '走过一层又一层，我的向量也在不断更新。',
    ],
    [
      '模型根据我最后的向量，给下一个词块打分。',
      '分数换算成概率，候选就有了不同的机会。',
      '还可以按排名或累计概率，缩小抽取范围。',
    ],
    [
      '按概率抽出一个词块，它就接在了我的身后。',
      '这次抽到的词块，会成为新的最后一个位置。',
      '轮到它带着更新后的上下文，继续往下写了。',
    ],
  ],
}

const lineSeconds = 6
const sceneSeconds = 18

export function narrationLine(topic: LabTopic, seconds: number, duration: number): string {
  const scenes = scripts[topic]
  const perScene = duration / scenes.length
  const time = Math.max(0, Math.min(seconds, duration - 0.001))
  return scenes[Math.floor(time / perScene)][Math.floor((time % perScene) / lineSeconds)]
}

export async function prepareVoice(topic: LabTopic, duration: number, signal: AbortSignal) {
  signal.throwIfAborted()
  if (typeof AudioContext === 'undefined') throw new Error('当前浏览器不支持配音，请切换到无声导出。')
  const context = new AudioContext()
  let track: MediaStreamTrack | undefined
  const dispose = () => {
    signal.removeEventListener('abort', dispose)
    track?.stop()
    if (context.state !== 'closed') void context.close()
  }
  signal.addEventListener('abort', dispose)
  try {
    await context.resume()
    const response = await fetch(`${import.meta.env.BASE_URL}lab-voice/${topic}.mp3`, { signal })
    if (!response.ok) throw new Error('语音文件加载失败。')
    const audio = await context.decodeAudioData(await response.arrayBuffer())
    signal.throwIfAborted()
    const destination = context.createMediaStreamDestination()
    track = destination.stream.getAudioTracks()[0]
    let origin = 0
    const start = () => {
      signal.throwIfAborted()
      origin = context.currentTime
      const perScene = duration / scripts[topic].length
      scripts[topic].forEach((_, i) => {
        const source = context.createBufferSource()
        source.buffer = audio
        source.connect(destination)
        source.start(origin + i * perScene, i * sceneSeconds, perScene)
      })
    }
    return { track, start, elapsed: () => context.currentTime - origin, dispose }
  } catch {
    dispose()
    signal.throwIfAborted()
    throw new Error('配音加载失败，请重试或切换到无声导出。')
  }
}
