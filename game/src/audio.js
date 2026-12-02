// A tiny generated engine note: two detuned saws through a low-pass, plus tyre
// hiss when the car slides. Created on the first key press, as browsers require.

export function createAudio() {
  let ctx = null;
  let engine = null;
  let gain = null;
  let filter = null;
  let hiss = null;
  let hissGain = null;
  let started = false;

  function start() {
    if (started) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
      gain = ctx.createGain();
      gain.gain.value = 0.0;
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      filter.Q.value = 3;
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 60;
      const sub = ctx.createOscillator();
      sub.type = 'square';
      sub.frequency.value = 40;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.35;
      engine.connect(filter);
      sub.connect(subGain);
      subGain.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let v = 12345;
      for (let i = 0; i < data.length; i++) {
        v = (v * 1103515245 + 12345) & 0x7fffffff;
        data[i] = ((v / 0x7fffffff) * 2 - 1) * 0.6;
      }
      hiss = ctx.createBufferSource();
      hiss.buffer = buffer;
      hiss.loop = true;
      const hissFilter = ctx.createBiquadFilter();
      hissFilter.type = 'highpass';
      hissFilter.frequency.value = 1800;
      hissGain = ctx.createGain();
      hissGain.gain.value = 0;
      hiss.connect(hissFilter);
      hissFilter.connect(hissGain);
      hissGain.connect(ctx.destination);

      engine.start();
      sub.start();
      hiss.start();
      started = true;
    } catch (err) {
      ctx = null;
    }
  }

  function update(speed, throttle, slip) {
    if (!started || !ctx) return;
    const t = ctx.currentTime;
    const kmh = Math.abs(speed) * 3.6;
    const gear = Math.min(6, 1 + Math.floor(kmh / 42));
    const rpm = 55 + (kmh % 42) * 3.2 + gear * 14;
    engine.frequency.setTargetAtTime(rpm, t, 0.05);
    filter.frequency.setTargetAtTime(500 + kmh * 9, t, 0.08);
    gain.gain.setTargetAtTime(0.035 + throttle * 0.05, t, 0.08);
    hissGain.gain.setTargetAtTime(Math.min(0.09, slip * 0.03), t, 0.06);
  }

  return { start, update };
}
