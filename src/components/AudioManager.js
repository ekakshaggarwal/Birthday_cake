import { AUDIO_TRACKS } from '../config/audioConfig.js';

/**
 * File-based HTMLAudio playback controller.
 * Plays external audio files configured in `src/config/audioConfig.js`
 * (no synthetic or procedural music generation), respects autoplay restrictions,
 * and supports smooth transitions, mute, and master volume control.
 */
export class AudioManager {
  constructor() {
    this.muted = false;
    this.volume = 0.75;
    this.started = false;
    this.tracks = new Map();
    this.available = new Map();
    this.fadeRafs = new Map();
    this.birthdayPlaying = false;
  }

  async #probeAndCreateAudio(key, cfg) {
    try {
      const res = await fetch(cfg.url, { method: 'HEAD' });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || contentType.includes('text/html')) {
        this.available.set(key, false);
        return null;
      }
      const audio = new Audio(cfg.url);
      audio.loop = Boolean(cfg.loop);
      audio.preload = 'auto';
      audio.volume = 0;
      this.tracks.set(key, audio);
      this.available.set(key, true);
      return audio;
    } catch {
      this.available.set(key, false);
      return null;
    }
  }

  async initAndStart() {
    if (this.started) return;
    this.started = true;

    const entries = Object.entries(AUDIO_TRACKS);
    await Promise.all(entries.map(([key, cfg]) => this.#probeAndCreateAudio(key, cfg)));

    const ambience = this.tracks.get('gardenAmbience');
    if (ambience) {
      ambience.play().catch(() => {});
      this.#fadeTrack('gardenAmbience', AUDIO_TRACKS.gardenAmbience.volume, 2000);
    }

    const bgm = this.tracks.get('romanticBgm');
    if (bgm) {
      bgm.play().catch(() => {});
      this.#fadeTrack('romanticBgm', AUDIO_TRACKS.romanticBgm.volume, 2400);
    }
  }

  #effectiveVolume(trackTargetVolume) {
    return this.muted ? 0 : Math.min(1, Math.max(0, trackTargetVolume * this.volume));
  }

  #fadeTrack(key, targetTrackVol, durationMs = 1200) {
    const audio = this.tracks.get(key);
    if (!audio) return;

    const prevRaf = this.fadeRafs.get(key);
    if (prevRaf) cancelAnimationFrame(prevRaf);

    const startVol = audio.volume;
    const endVol = this.#effectiveVolume(targetTrackVol);
    const startTime = performance.now();

    const step = (now) => {
      const t = Math.min(1, (now - startTime) / Math.max(1, durationMs));
      const eased = t * t * (3 - 2 * t);
      audio.volume = startVol + (endVol - startVol) * eased;
      if (t < 1) {
        this.fadeRafs.set(key, requestAnimationFrame(step));
      } else {
        this.fadeRafs.delete(key);
      }
    };
    this.fadeRafs.set(key, requestAnimationFrame(step));
  }

  setVolume(val) {
    this.volume = Math.min(1, Math.max(0, Number(val)));
    this.tracks.forEach((audio, key) => {
      const cfg = AUDIO_TRACKS[key];
      if (!cfg) return;
      if (key === 'romanticBgm' && this.birthdayPlaying) {
        audio.volume = this.#effectiveVolume(cfg.volume * 0.15);
      } else {
        audio.volume = this.#effectiveVolume(cfg.volume);
      }
    });
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this.setVolume(this.volume);
  }

  fadeOutCandles() {
    // Reserved for optional candle audio stem
  }

  playExtinguishWhoosh(delaySec = 0) {
    if (!this.started) return;
    const cfg = AUDIO_TRACKS.extinguish;
    if (!this.available.get('extinguish')) return;

    window.setTimeout(() => {
      const sfx = new Audio(cfg.url);
      sfx.volume = this.#effectiveVolume(cfg.volume);
      sfx.play().catch(() => {});
    }, delaySec * 1000);
  }

  /**
   * Starts the birthday song synchronously inside the knife-pickup user gesture,
   * creating/updating the Audio element directly from AUDIO_TRACKS.birthdaySong.url
   * so it works even across HMR reloads or if preloading was deferred.
   */
  playBirthdaySong() {
    if (this.birthdayPlaying) return;
    this.started = true;

    const cfg = AUDIO_TRACKS.birthdaySong;
    if (!cfg?.url) return;

    // Smoothly duck background music during the birthday song
    if (this.tracks.has('romanticBgm')) {
      this.#fadeTrack('romanticBgm', AUDIO_TRACKS.romanticBgm.volume * 0.15, 900);
    }

    let song = this.tracks.get('birthdaySong');
    if (!song || !song.src.endsWith(cfg.url)) {
      if (song) {
        song.pause();
      }
      song = new Audio(cfg.url);
      song.loop = Boolean(cfg.loop);
      song.preload = 'auto';
      this.tracks.set('birthdaySong', song);
    }

    if (song.readyState > 0 && song.currentTime > 0) {
      song.currentTime = 0;
    }
    song.volume = this.#effectiveVolume(cfg.volume);
    this.birthdayPlaying = true;

    song.onended = () => {
      this.birthdayPlaying = false;
      if (this.tracks.has('romanticBgm')) {
        this.#fadeTrack('romanticBgm', AUDIO_TRACKS.romanticBgm.volume, 1800);
      }
    };

    const playPromise = song.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err) => {
        this.birthdayPlaying = false;
        console.warn('Birthday song playback failed:', err);
      });
    }
  }

  dispose() {
    this.started = false;
    this.birthdayPlaying = false;
    this.fadeRafs.forEach((raf) => cancelAnimationFrame(raf));
    this.fadeRafs.clear();
    this.tracks.forEach((audio) => {
      audio.pause();
      audio.src = '';
    });
    this.tracks.clear();
    this.available.clear();
  }
}
