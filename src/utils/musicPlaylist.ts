export interface MusicTrack {
  id: string;
  title: string;
  subtitle: string;
  src: string;
  playbackRate: number;
}

export type PlayerRepeatMode = 'all' | 'one';

export const MUSIC_PLAYLIST: readonly MusicTrack[] = [
  {
    id: 'soft-festival-bgm',
    title: 'Тёплое ожидание',
    subtitle: 'Праздничная мелодия',
    src: '/assets/aistudio/kontraa_skeleton_improvisation_soft_bgm__1__659d05ff.mp3',
    playbackRate: 0.98,
  },
  {
    id: 'streetlamps-at-two',
    title: 'Streetlamps at Two',
    subtitle: 'Тёплый свет фонарей',
    src: '/assets/aistudio/streetlamps_at_two__1__1b50d3af.mp3',
    playbackRate: 1.0,
  },
  {
    id: 'keys-in-sunlight',
    title: 'Keys in Sunlight',
    subtitle: 'Солнечные клавиши',
    src: '/assets/aistudio/keys_in_sunlight_d605704e.mp3',
    playbackRate: 1.0,
  },
] as const;

export function normalizeTrackIndex(index: number, total: number = MUSIC_PLAYLIST.length): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  const safeIdx = Number.isFinite(index) ? Math.trunc(index) : 0;
  return ((safeIdx % total) + total) % total;
}

export function getNextTrackIndex(
  currentIndex: number,
  total: number = MUSIC_PLAYLIST.length
): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  return normalizeTrackIndex(currentIndex + 1, total);
}

export function getPrevTrackIndex(
  currentIndex: number,
  total: number = MUSIC_PLAYLIST.length
): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  return normalizeTrackIndex(currentIndex - 1, total);
}

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function clampSeekTime(targetSeconds: number, durationSeconds: number): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return 0;
  if (!Number.isFinite(targetSeconds)) return 0;
  return Math.max(0, Math.min(durationSeconds, targetSeconds));
}
