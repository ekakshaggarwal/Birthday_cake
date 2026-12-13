/**
 * Audio asset configuration & breath detection defaults.
 *
 * Place your custom audio files inside `public/audio/` matching the filenames below
 * (or update these URLs if using different filenames or extensions).
 */
export const AUDIO_TRACKS = {
  gardenAmbience: {
    url: '/audio/garden-ambience.mp3',
    volume: 0.35,
    loop: true,
  },
  romanticBgm: {
    url: '/audio/romantic-bgm.mp3',
    volume: 0.45,
    loop: true,
  },
  extinguish: {
    url: '/audio/extinguish.mp3',
    volume: 0.55,
    loop: false,
  },
  birthdaySong: {
    url: '/audio/leberch-happy-birthday-581704.mp3',
    volume: 0.68,
    loop: false,
  },
};

export const BREATH_DEFAULTS = {
  /** 0.15 (minimum / strict against background noise) to 0.95 (very sensitive) */
  sensitivity: 0.15,
  /** Minimum sustained blow duration in ms before extinguishing triggers */
  holdDurationMs: 220,
  /** Low-frequency airflow emphasis cutoff in Hz */
  airflowLowHz: 55,
  airflowHighHz: 520,
};
