// A short splash, the rising pitch of a trapped bubble, then two soft reflections.
function waterDrop(audio: AudioContext) {
  const rate = audio.sampleRate
  const buffer = audio.createBuffer(1, Math.ceil(rate * .42), rate)
  const samples = buffer.getChannelData(0)
  const near = Math.round(.031 * rate), far = Math.round(.053 * rate)
  let phase = 0
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate
    phase += 2 * Math.PI * (1180 - 650 * Math.exp(-t / .038)) / rate
    const splash = (.02 * Math.sin(2.08 * phase) + .009 * (Math.random() - .5)) * Math.exp(-t / .008)
    const bubble = .095 * Math.sin(phase) * Math.exp(-t / .043)
    samples[i] = (splash + bubble) * (1 - Math.exp(-t / .0018))
    if (i >= near) samples[i] += .16 * samples[i - near]
    if (i >= far) samples[i] += .09 * samples[i - far]
  }
  return buffer
}

export function createDropSound() {
  let active: AudioContext | undefined

  function dispose() {
    const audio = active
    active = undefined
    void audio?.close().catch(() => {})
  }

  // Call in the click handler while the browser still grants user activation.
  function play(delaySeconds: number) {
    if (active || typeof AudioContext === 'undefined') return
    try {
      const audio = new AudioContext()
      active = audio
      const finish = () => { if (active === audio) dispose() }
      void audio.resume().catch(finish)
      const drop = audio.createBufferSource()
      drop.buffer = waterDrop(audio)
      drop.connect(audio.destination)
      drop.onended = finish
      drop.start(audio.currentTime + Math.max(0, delaySeconds))
    } catch {
      dispose()
    }
  }

  return { play, dispose }
}
