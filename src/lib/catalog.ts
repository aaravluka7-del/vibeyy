import type { Reel, StudioCoverOption, UserProfile } from '../types';

export const STUDIO_COVERS: StudioCoverOption[] = [
  {
    id: 'synth',
    label: 'Analog Synth',
    preset: 'synth',
    posterUrl: '/src/assets/images/reel_neon_studio_1798428413220.jpg',
    defaultGenre: 'Electronic',
    defaultBpm: 102,
  },
  {
    id: 'guitar',
    label: 'Rooftop Acoustic',
    preset: 'guitar',
    posterUrl: '/src/assets/images/reel_rooftop_guitar_1798428414378.jpg',
    defaultGenre: 'Acoustic',
    defaultBpm: 84,
  },
  {
    id: 'vinyl',
    label: 'Midnight Vinyl',
    preset: 'vinyl',
    posterUrl: '/src/assets/images/reel_vinyl_turntable_1798428414413.jpg',
    defaultGenre: 'Lo-Fi',
    defaultBpm: 76,
  },
  {
    id: 'vocals',
    label: 'Studio Booth',
    preset: 'vocals',
    posterUrl: '/src/assets/images/reel_live_vocals_1798428414975.jpg',
    defaultGenre: 'R&B',
    defaultBpm: 92,
  },
  {
    id: 'piano',
    label: 'Concert Grand',
    preset: 'piano',
    posterUrl: '/src/assets/images/reel_midnight_piano_1798428415476.jpg',
    defaultGenre: 'Classical',
    defaultBpm: 68,
  },
  {
    id: 'beats',
    label: 'Hardware Pads',
    preset: 'beats',
    posterUrl: '/src/assets/images/reel_beatmaker_pads_1798428416142.jpg',
    defaultGenre: 'Hip-Hop',
    defaultBpm: 94,
  },
];

const now = Date.now();

export const CURATED_CREATORS: Record<string, UserProfile> = {
  curated_kieran: {
    uid: 'curated_kieran',
    username: 'kieran.tapes',
    displayName: 'Kieran Hale',
    bio: 'Analog synthesizers, warm tape saturation, and late-night studio loops from Bristol.',
    avatarUrl: '/src/assets/images/reel_neon_studio_1798428413220.jpg',
    favoriteGenres: ['Electronic', 'Ambient', 'Lo-Fi'],
    followersCount: 18400,
    followingCount: 142,
    reelsCount: 1,
    createdAtMs: now - 1000 * 60 * 60 * 24 * 60,
    updatedAtMs: now - 1000 * 60 * 60 * 12,
    isCurated: true,
  },
  curated_rowan: {
    uid: 'curated_rowan',
    username: 'rowan.dusk',
    displayName: 'Rowan Mercer',
    bio: 'Unplugged rooftop takes and quiet acoustic demos written after sundown.',
    avatarUrl: '/src/assets/images/reel_rooftop_guitar_1798428414378.jpg',
    favoriteGenres: ['Acoustic', 'Indie'],
    followersCount: 12900,
    followingCount: 98,
    reelsCount: 1,
    createdAtMs: now - 1000 * 60 * 60 * 24 * 52,
    updatedAtMs: now - 1000 * 60 * 60 * 20,
    isCurated: true,
  },
  curated_nora: {
    uid: 'curated_nora',
    username: 'echoes.vinyl',
    displayName: 'Nora Solis',
    bio: 'Curating dusty jazz pressings, warm Rhodes sketches, and late-hour listening notes.',
    avatarUrl: '/src/assets/images/reel_vinyl_turntable_1798428414413.jpg',
    favoriteGenres: ['Lo-Fi', 'R&B', 'Ambient'],
    followersCount: 26300,
    followingCount: 215,
    reelsCount: 1,
    createdAtMs: now - 1000 * 60 * 60 * 24 * 90,
    updatedAtMs: now - 1000 * 60 * 60 * 6,
    isCurated: true,
  },
  curated_maya: {
    uid: 'curated_maya',
    username: 'maya.atelier',
    displayName: 'Maya Bennett',
    bio: 'One-take vocal sketches recorded straight to a vintage condenser mic.',
    avatarUrl: '/src/assets/images/reel_live_vocals_1798428414975.jpg',
    favoriteGenres: ['R&B', 'Alternative', 'Indie'],
    followersCount: 31800,
    followingCount: 174,
    reelsCount: 1,
    createdAtMs: now - 1000 * 60 * 60 * 24 * 75,
    updatedAtMs: now - 1000 * 60 * 60 * 4,
    isCurated: true,
  },
  curated_elias: {
    uid: 'curated_elias',
    username: 'elias.keys',
    displayName: 'Elias Lindholm',
    bio: 'Minimalist nocturnal piano pieces recorded in empty concert halls.',
    avatarUrl: '/src/assets/images/reel_midnight_piano_1798428415476.jpg',
    favoriteGenres: ['Classical', 'Ambient'],
    followersCount: 15200,
    followingCount: 64,
    reelsCount: 1,
    createdAtMs: now - 1000 * 60 * 60 * 24 * 45,
    updatedAtMs: now - 1000 * 60 * 60 * 28,
    isCurated: true,
  },
  curated_devon: {
    uid: 'curated_devon',
    username: 'devon.mpc',
    displayName: 'Devon Sato',
    bio: 'Chopped vinyl drums and dusty late-night sampler sketches on hardware pads.',
    avatarUrl: '/src/assets/images/reel_beatmaker_pads_1798428416142.jpg',
    favoriteGenres: ['Hip-Hop', 'Lo-Fi', 'Electronic'],
    followersCount: 22100,
    followingCount: 189,
    reelsCount: 1,
    createdAtMs: now - 1000 * 60 * 60 * 24 * 40,
    updatedAtMs: now - 1000 * 60 * 60 * 9,
    isCurated: true,
  },
};

export const CURATED_REELS: Reel[] = [
  {
    id: 'curated_reel_01',
    authorId: 'curated_kieran',
    authorUsername: 'kieran.tapes',
    authorDisplayName: 'Kieran Hale',
    authorAvatarUrl: '/src/assets/images/reel_neon_studio_1798428413220.jpg',
    title: 'Amber Circuit (2 AM Cut)',
    artistName: 'Kieran Hale',
    caption: 'Single take patched through an old spring reverb tank before shutting down the desk.',
    genre: 'Electronic',
    durationSec: 32,
    bpm: 102,
    mediaType: 'studio',
    videoUrl: '',
    instagramUrl: '',
    posterUrl: '/src/assets/images/reel_neon_studio_1798428413220.jpg',
    audioPreset: 'synth',
    visibility: 'public',
    likesCount: 1284,
    commentsCount: 42,
    sharesCount: 189,
    createdAtMs: now - 1000 * 60 * 60 * 3,
    updatedAtMs: now - 1000 * 60 * 60 * 3,
    isCurated: true,
  },
  {
    id: 'curated_reel_02',
    authorId: 'curated_nora',
    authorUsername: 'echoes.vinyl',
    authorDisplayName: 'Nora Solis',
    authorAvatarUrl: '/src/assets/images/reel_vinyl_turntable_1798428414413.jpg',
    title: 'Echoes in Time',
    artistName: 'Nora Solis',
    caption: 'First spin of the test pressing. Warm low-end Rhodes over quiet room air.',
    genre: 'Lo-Fi',
    durationSec: 28,
    bpm: 76,
    mediaType: 'studio',
    videoUrl: '',
    instagramUrl: '',
    posterUrl: '/src/assets/images/reel_vinyl_turntable_1798428414413.jpg',
    audioPreset: 'vinyl',
    visibility: 'public',
    likesCount: 2410,
    commentsCount: 68,
    sharesCount: 312,
    createdAtMs: now - 1000 * 60 * 60 * 7,
    updatedAtMs: now - 1000 * 60 * 60 * 7,
    isCurated: true,
  },
  {
    id: 'curated_reel_03',
    authorId: 'curated_maya',
    authorUsername: 'maya.atelier',
    authorDisplayName: 'Maya Bennett',
    authorAvatarUrl: '/src/assets/images/reel_live_vocals_1798428414975.jpg',
    title: 'Quiet Rooms',
    artistName: 'Maya Bennett',
    caption: 'Wrote the chorus while waiting for rain to clear outside the booth.',
    genre: 'R&B',
    durationSec: 36,
    bpm: 92,
    mediaType: 'studio',
    videoUrl: '',
    instagramUrl: '',
    posterUrl: '/src/assets/images/reel_live_vocals_1798428414975.jpg',
    audioPreset: 'vocals',
    visibility: 'public',
    likesCount: 3890,
    commentsCount: 114,
    sharesCount: 520,
    createdAtMs: now - 1000 * 60 * 60 * 14,
    updatedAtMs: now - 1000 * 60 * 60 * 14,
    isCurated: true,
  },
  {
    id: 'curated_reel_04',
    authorId: 'curated_rowan',
    authorUsername: 'rowan.dusk',
    authorDisplayName: 'Rowan Mercer',
    authorAvatarUrl: '/src/assets/images/reel_rooftop_guitar_1798428414378.jpg',
    title: 'Northline Skylight',
    artistName: 'Rowan Mercer',
    caption: 'Captured on a single condenser as the city lights came on below the roof.',
    genre: 'Acoustic',
    durationSec: 34,
    bpm: 84,
    mediaType: 'studio',
    videoUrl: '',
    instagramUrl: '',
    posterUrl: '/src/assets/images/reel_rooftop_guitar_1798428414378.jpg',
    audioPreset: 'guitar',
    visibility: 'public',
    likesCount: 1756,
    commentsCount: 53,
    sharesCount: 244,
    createdAtMs: now - 1000 * 60 * 60 * 22,
    updatedAtMs: now - 1000 * 60 * 60 * 22,
    isCurated: true,
  },
  {
    id: 'curated_reel_05',
    authorId: 'curated_devon',
    authorUsername: 'devon.mpc',
    authorDisplayName: 'Devon Sato',
    authorAvatarUrl: '/src/assets/images/reel_beatmaker_pads_1798428416142.jpg',
    title: 'Walnut Desk Flip',
    artistName: 'Devon Sato',
    caption: 'Unquantized swing straight off the hardware pads with zero edits.',
    genre: 'Hip-Hop',
    durationSec: 26,
    bpm: 94,
    mediaType: 'studio',
    videoUrl: '',
    instagramUrl: '',
    posterUrl: '/src/assets/images/reel_beatmaker_pads_1798428416142.jpg',
    audioPreset: 'beats',
    visibility: 'public',
    likesCount: 2145,
    commentsCount: 79,
    sharesCount: 298,
    createdAtMs: now - 1000 * 60 * 60 * 30,
    updatedAtMs: now - 1000 * 60 * 60 * 30,
    isCurated: true,
  },
  {
    id: 'curated_reel_06',
    authorId: 'curated_elias',
    authorUsername: 'elias.keys',
    authorDisplayName: 'Elias Lindholm',
    authorAvatarUrl: '/src/assets/images/reel_midnight_piano_1798428415476.jpg',
    title: 'Nocturne in D Flat',
    artistName: 'Elias Lindholm',
    caption: 'Empty auditorium, soft damper pedal, and the last beam of evening light.',
    genre: 'Classical',
    durationSec: 40,
    bpm: 68,
    mediaType: 'studio',
    videoUrl: '',
    instagramUrl: '',
    posterUrl: '/src/assets/images/reel_midnight_piano_1798428415476.jpg',
    audioPreset: 'piano',
    visibility: 'public',
    likesCount: 1620,
    commentsCount: 38,
    sharesCount: 205,
    createdAtMs: now - 1000 * 60 * 60 * 44,
    updatedAtMs: now - 1000 * 60 * 60 * 44,
    isCurated: true,
  },
];

export function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}m`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(Math.max(0, Math.floor(n)));
}

export function formatRelativeTime(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function extractInstagramUrl(raw: string): string | null {
  if (!raw) return null;
  const match = raw.match(/https?:\/\/(?:www\.)?instagram\.com\/(?:reel|reels|p)\/[A-Za-z0-9_\-]+(?:\/[^\s]*)?/i);
  if (!match) return null;
  const clean = match[0].split('?')[0].replace(/\/$/, '');
  return clean.startsWith('http://') ? clean.replace('http://', 'https://') : clean;
}

export function getInstagramEmbedUrl(url: string): string | null {
  const match = url.match(/instagram\.com\/(?:reel|reels|p)\/([A-Za-z0-9_\-]+)/i);
  if (!match) return null;
  return `https://www.instagram.com/reel/${match[1]}/embed/captioned/`;
}

export function normalizeUsernameInput(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 24);
}
