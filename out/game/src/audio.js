// Signal Keeper — tiny WebAudio blips generated in code, no files, never required.
// Every sound is a short oscillator burst; if AudioContext is unavailable (a
// headless capture, a strict autoplay policy) every call becomes a silent no-op.

export function createAudio() {
  let ctx = null;
  const ensure = () => {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = AC ? new AC() : null;
    } catch {
      ctx = null;
    }
    return ctx;
  };

  function blip(freq, duration, type, gainPeak) {
    const audio = ensure();
    if (!audio) return;
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audio.currentTime);
    gain.gain.setValueAtTime(0.0001, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(gainPeak, audio.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + duration + 0.02);
  }

  return {
    catch(edge) { blip(edge ? 880 : 520, 0.09, 'square', 0.05); },
    split() { blip(300, 0.14, 'sawtooth', 0.045); },
    nodeLost() { blip(140, 0.26, 'triangle', 0.07); },
    wave() { blip(660, 0.12, 'sine', 0.04); },
    surge() { blip(220, 0.4, 'sawtooth', 0.05); },
    over() { blip(110, 0.5, 'triangle', 0.06); },
  };
}
