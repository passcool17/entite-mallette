// In-app playback gain for French voice recordings that sit clearly off the −17.5 LUFS target (list 7d7634b).
// Files in audio-fr/v/ are not remastered or re-encoded.
// Target integrated loudness −17.5 LUFS, true-peak cap strictly below −1 dBTP
// (boosts: min of the LUFS lift and the peak headroom minus 0.05 dB; cuts: exact LUFS drop, always peak-safe).
// Measured 2026-12-04 with ffmpeg ebur128=peak=true. English recordings are unchanged.
export const FR_VOICE_TARGET_LUFS = -17.5;
export const FR_VOICE_PEAK_CAP_DBTP = -1;

export const FR_VOICE_GAIN = {
  'j5.h1.mp3': { lufs: -22.1, tp: -2.0, gainDb: 0.95, gain: 1.1156, lufsAfter: -21.2, tpAfter: -1.05 },
  'j7.h3-2.mp3': { lufs: -21.8, tp: -1.9, gainDb: 0.85, gain: 1.1028, lufsAfter: -20.9, tpAfter: -1.05 },
  'j9.h2.mp3': { lufs: -21.7, tp: -1.8, gainDb: 0.75, gain: 1.0902, lufsAfter: -20.9, tpAfter: -1.05 },
  'j3.h3-5.mp3': { lufs: -21.6, tp: -1.8, gainDb: 0.75, gain: 1.0902, lufsAfter: -20.9, tpAfter: -1.05 },
  'j4.h3.mp3': { lufs: -21.6, tp: -2.1, gainDb: 1.05, gain: 1.1285, lufsAfter: -20.6, tpAfter: -1.05 },
  'j3.h3-3.mp3': { lufs: -21.4, tp: -2.0, gainDb: 0.95, gain: 1.1156, lufsAfter: -20.4, tpAfter: -1.05 },
  'j3.h1.mp3': { lufs: -21.3, tp: -2.0, gainDb: 0.95, gain: 1.1156, lufsAfter: -20.4, tpAfter: -1.05 },
  'j3.h3-4.mp3': { lufs: -21.1, tp: -1.9, gainDb: 0.85, gain: 1.1028, lufsAfter: -20.2, tpAfter: -1.05 },
  'eyeTap.mp3': { lufs: -20.8, tp: -1.9, gainDb: 0.85, gain: 1.1028, lufsAfter: -19.9, tpAfter: -1.05 },
  'taunt1.mp3': { lufs: -20.8, tp: -1.9, gainDb: 0.85, gain: 1.1028, lufsAfter: -19.9, tpAfter: -1.05 },
  'j8.core.mp3': { lufs: -20.7, tp: -1.9, gainDb: 0.85, gain: 1.1028, lufsAfter: -19.8, tpAfter: -1.05 },
  'j5.h3-5.mp3': { lufs: -20.6, tp: -2.0, gainDb: 0.95, gain: 1.1156, lufsAfter: -19.7, tpAfter: -1.05 },
  'j7.h3-3.mp3': { lufs: -20.6, tp: -1.9, gainDb: 0.85, gain: 1.1028, lufsAfter: -19.8, tpAfter: -1.05 },
  'taunt3.mp3': { lufs: -20.4, tp: -2.0, gainDb: 0.95, gain: 1.1156, lufsAfter: -19.4, tpAfter: -1.05 },
  'j5.h3-4.mp3': { lufs: -20.3, tp: -1.9, gainDb: 0.85, gain: 1.1028, lufsAfter: -19.4, tpAfter: -1.05 },
  'j7.h2.mp3': { lufs: -15.7, tp: -1.8, gainDb: -1.8, gain: 0.8128, lufsAfter: -17.5, tpAfter: -3.6 },
  'j3.intro.mp3': { lufs: -15.5, tp: -1.9, gainDb: -2.0, gain: 0.7943, lufsAfter: -17.5, tpAfter: -3.9 },
};

/** Linear gain for a mapped voice path. 1 = no change (English, or a file not in the table). */
export function voiceGainFor(mappedRel) {
  const rel = String(mappedRel || '');
  if (!rel.includes('audio-fr/')) return 1;
  const name = rel.split('/').pop();
  return FR_VOICE_GAIN[name]?.gain ?? 1;
}
