export type Genre =
  | 'Lo-Fi'
  | 'Indie'
  | 'Electronic'
  | 'R&B'
  | 'Acoustic'
  | 'Ambient'
  | 'Hip-Hop'
  | 'Classical'
  | 'Alternative';

export const GENRES: Genre[] = [
  'Lo-Fi',
  'Indie',
  'Electronic',
  'R&B',
  'Acoustic',
  'Ambient',
  'Hip-Hop',
  'Classical',
  'Alternative',
];

export type MediaType = 'video' | 'instagram' | 'studio';

export type AudioPreset = 'synth' | 'guitar' | 'vinyl' | 'vocals' | 'piano' | 'beats' | 'none';

export type AppView = 'feed' | 'discover' | 'upload' | 'profile';

export type FeedScope = 'for-you' | 'following';

// Blueprint-synced validation constraints
export const VALIDATION = {
  usernameMin: 3,
  usernameMax: 24,
  usernameRegex: /^[a-z0-9_.]+$/,
  idRegex: /^[a-zA-Z0-9_\-]+$/,
  displayNameMax: 50,
  bioMax: 160,
  titleMax: 80,
  artistNameMax: 80,
  captionMax: 300,
  commentMax: 300,
  videoUrlMax: 1000,
  instagramUrlMax: 500,
  posterUrlMax: 600,
  maxFavoriteGenres: 5,
  bpmMin: 40,
  bpmMax: 220,
  durationMin: 1,
  durationMax: 600,
} as const;

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  favoriteGenres: string[];
  followersCount: number;
  followingCount: number;
  reelsCount: number;
  createdAtMs: number;
  updatedAtMs: number;
  isCurated?: boolean;
}

export interface Reel {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl: string;
  title: string;
  artistName: string;
  caption: string;
  genre: Genre;
  durationSec: number;
  bpm: number;
  mediaType: MediaType;
  videoUrl: string;
  instagramUrl: string;
  posterUrl: string;
  audioPreset: AudioPreset;
  visibility: 'public';
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  createdAtMs: number;
  updatedAtMs: number;
  isCurated?: boolean;
}

export interface ReelComment {
  id: string;
  reelId: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl: string;
  text: string;
  createdAtMs: number;
}

export interface SharedPayload {
  kind: 'video' | 'link' | 'rejected';
  title: string;
  text: string;
  url: string;
  instagramUrl: string;
  videoFile?: File | null;
  rejectedReason?: string;
  timestamp?: number;
}

export interface StudioCoverOption {
  id: string;
  label: string;
  preset: AudioPreset;
  posterUrl: string;
  defaultGenre: Genre;
  defaultBpm: number;
}
