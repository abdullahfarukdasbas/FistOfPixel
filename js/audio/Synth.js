// Prosedürel 16-bit ses sentezi yardımcıları (harici ses dosyası yok).
// - Osilatörler: kare (pulse genişliği seçilebilir), üçgen, testere, gürültü
// - ADSR zarfı ve pitch sweep (frekans kayması)
// Tüm fonksiyonlar `when` (AudioContext zamanı) ile önceden zamanlanabilir;
// müzik tracker'ı ve SFX aynı yardımcıları kullanır.

const NOTE_INDEX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 'A4' → 440, 'C#5' / 'Db5' destekli. Geçersiz giriş → 0. */
export function noteFreq(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) return 0;
  let n = NOTE_INDEX[m[1]];
  if (m[2] === '#') n++;
  else if (m[2] === 'b') n--;
  const midi = (parseInt(m[3], 10) + 1) * 12 + n;
  return midiFreq(midi);
}

export function midiFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** 'A4' → MIDI numarası (müzik akorları için). */
export function noteMidi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) return -1;
  let n = NOTE_INDEX[m[1]];
  if (m[2] === '#') n++;
  else if (m[2] === 'b') n--;
  return (parseInt(m[3], 10) + 1) * 12 + n;
}

export class Synth {
  /** @param {AudioContext} ctx */
  constructor(ctx) {
    this.ctx = ctx;
    this._pulse = new Map();   // duty → PeriodicWave
    this._noise = null;        // beyaz gürültü tamponu
    this._metal = null;        // periyodik "metalik" gürültü (NES kısa mod benzeri)
  }

  /** Belirli görev döngülü (duty) kare dalga: 0.5 klasik kare, 0.25 / 0.125 ince 16-bit tını. */
  pulseWave(duty) {
    const key = Math.round(duty * 1000);
    let w = this._pulse.get(key);
    if (w) return w;
    const N = 48;
    const real = new Float32Array(N);
    const imag = new Float32Array(N);
    for (let n = 1; n < N; n++) {
      // Pulse dalgasının Fourier katsayıları
      imag[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty) * Math.sin(n * Math.PI * duty) * 2;
      real[n] = (2 / (n * Math.PI)) * Math.sin(2 * n * Math.PI * duty);
    }
    w = this.ctx.createPeriodicWave(real, imag);
    this._pulse.set(key, w);
    return w;
  }

  noiseBuffer(metallic = false) {
    if (metallic && this._metal) return this._metal;
    if (!metallic && this._noise) return this._noise;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * (metallic ? 0.25 : 1));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    if (metallic) {
      // 93 örneklik tekrar eden desen → tonal, metalik gürültü
      const period = 93;
      const pat = new Float32Array(period);
      let lfsr = 0x7ace;
      for (let i = 0; i < period; i++) {
        const bit = (lfsr ^ (lfsr >> 6)) & 1;
        lfsr = (lfsr >> 1) | (bit << 14);
        pat[i] = bit ? 1 : -1;
      }
      for (let i = 0; i < len; i++) d[i] = pat[i % period];
      this._metal = buf;
    } else {
      let lfsr = 1;
      for (let i = 0; i < len; i++) {
        // 15 bit LFSR: konsol tarzı sert beyaz gürültü
        const bit = (lfsr ^ (lfsr >> 1)) & 1;
        lfsr = (lfsr >> 1) | (bit << 14);
        d[i] = (lfsr & 1 ? 1 : -1) * 0.9;
      }
      this._noise = buf;
    }
    return buf;
  }

  /**
   * ADSR zarfını bir GainNode'a uygular.
   * @returns {number} sesin tamamen bittiği zaman
   */
  envelope(gain, when, { attack = 0.005, decay = 0.05, sustain = 0.6, release = 0.05, hold = 0, vol = 0.3 }) {
    const g = gain.gain;
    const peak = Math.max(0.0001, vol);
    const sus = Math.max(0.0001, vol * sustain);
    g.cancelScheduledValues(when);
    g.setValueAtTime(0.0001, when);
    g.linearRampToValueAtTime(peak, when + attack);
    g.linearRampToValueAtTime(sus, when + attack + decay);
    const relStart = when + attack + decay + hold;
    g.setValueAtTime(sus, relStart);
    g.exponentialRampToValueAtTime(0.0001, relStart + release);
    return relStart + release;
  }

  /**
   * Tek ton çalar.
   * @param {AudioNode} dest
   * @param {object} o
   * @param {'square'|'pulse25'|'pulse12'|'triangle'|'sawtooth'|'sine'} [o.wave]
   * @param {number} o.freq          başlangıç frekansı (Hz)
   * @param {number} [o.freqEnd]     pitch sweep hedefi (Hz)
   * @param {number} [o.sweep]       sweep süresi (sn); verilmezse tüm ses boyunca
   * @param {'exp'|'lin'} [o.curve]
   * @param {number} [o.vibrato]     vibrato derinliği (cent)
   * @param {number} [o.when]
   */
  tone(dest, o) {
    const ctx = this.ctx;
    const when = Math.max(ctx.currentTime, o.when ?? ctx.currentTime);
    const osc = ctx.createOscillator();
    const wave = o.wave || 'square';
    if (wave === 'pulse25') osc.setPeriodicWave(this.pulseWave(0.25));
    else if (wave === 'pulse12') osc.setPeriodicWave(this.pulseWave(0.125));
    else osc.type = wave;
    const f0 = Math.max(20, o.freq);
    osc.frequency.setValueAtTime(f0, when);
    const gain = ctx.createGain();
    const end = this.envelope(gain, when, o);
    if (o.freqEnd) {
      const t1 = when + (o.sweep ?? end - when);
      const f1 = Math.max(20, o.freqEnd);
      if (o.curve === 'lin') osc.frequency.linearRampToValueAtTime(f1, t1);
      else osc.frequency.exponentialRampToValueAtTime(f1, t1);
    }
    let lfo = null;
    if (o.vibrato) {
      lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = o.vibratoRate || 6;
      lg.gain.value = o.vibrato;
      lfo.connect(lg).connect(osc.detune);
      lfo.start(when + 0.08);
      lfo.stop(end + 0.02);
    }
    osc.connect(gain).connect(dest);
    osc.start(when);
    osc.stop(end + 0.02);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
      if (lfo) lfo.disconnect();
    };
    return end;
  }

  /**
   * Gürültü patlaması (davul, patlama, kırılma).
   * @param {object} o
   * @param {'lowpass'|'highpass'|'bandpass'} [o.filter]
   * @param {number} [o.cutoff]      filtre frekansı
   * @param {number} [o.cutoffEnd]   filtre sweep hedefi
   * @param {number} [o.q]
   * @param {boolean} [o.metallic]
   * @param {number} [o.rate]        oynatma hızı (düşük = daha boğuk)
   */
  noise(dest, o) {
    const ctx = this.ctx;
    const when = Math.max(ctx.currentTime, o.when ?? ctx.currentTime);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(!!o.metallic);
    src.loop = true;
    src.playbackRate.value = o.rate ?? 1;
    const gain = ctx.createGain();
    const end = this.envelope(gain, when, o);
    let node = src;
    let filter = null;
    if (o.filter) {
      filter = ctx.createBiquadFilter();
      filter.type = o.filter;
      filter.frequency.setValueAtTime(o.cutoff ?? 2000, when);
      if (o.cutoffEnd) filter.frequency.exponentialRampToValueAtTime(Math.max(30, o.cutoffEnd), end);
      filter.Q.value = o.q ?? 0.8;
      node.connect(filter);
      node = filter;
    }
    node.connect(gain).connect(dest);
    src.start(when, Math.random() * 0.2);
    src.stop(end + 0.02);
    src.onended = () => {
      src.disconnect();
      if (filter) filter.disconnect();
      gain.disconnect();
    };
    return end;
  }

  /** Notalar dizisi (arpej / jingle): [{ n:'C5', d: süre, w?: dalga }] ardışık çalınır. */
  sequence(dest, notes, base = {}) {
    let t = Math.max(this.ctx.currentTime, base.when ?? this.ctx.currentTime);
    for (const n of notes) {
      if (n.n && n.n !== '-') {
        this.tone(dest, {
          ...base,
          wave: n.w || base.wave,
          freq: noteFreq(n.n),
          hold: Math.max(0, n.d - (base.attack ?? 0.005) - (base.decay ?? 0.05) - 0.01),
          vol: n.v ?? base.vol,
          when: t,
        });
      }
      t += n.d;
    }
    return t;
  }
}
