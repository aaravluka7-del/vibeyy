import React, { useState } from 'react';
import {
  ArrowLeft,
  Heart,
  Loader2,
  LogOut,
  Music2,
  Pencil,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatCompactCount,
  normalizeUsernameInput,
} from '../lib/catalog';
import { changeUsername, updateUserProfile } from '../lib/db';
import { PWAInstallButton } from './PWAInstallButton';
import { GENRES, VALIDATION, type Reel, type UserProfile } from '../types';

interface Props {
  profile: UserProfile | null;
  currentUser: UserProfile | null;
  reels: Reel[];
  isFollowing: boolean;
  onBack: () => void;
  onSelectReel: (reelId: string) => void;
  onDeleteReel: (reel: Reel) => Promise<void>;
  onToggleFollow: (profile: UserProfile) => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onSignOut: () => Promise<void>;
  onRequireAuth: () => void;
}

export const ProfileView: React.FC<Props> = ({
  profile,
  currentUser,
  reels,
  isFollowing,
  onBack,
  onSelectReel,
  onDeleteReel,
  onToggleFollow,
  onProfileUpdated,
  onSignOut,
  onRequireAuth,
}) => {
  const [editing, setEditing] = useState(false);
  const [editUsername, setEditUsername] = useState('');
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editGenres, setEditGenres] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState('');

  if (!profile) {
    return (
      <div className="h-full vibeyy-ambient-bg flex flex-col items-center justify-center p-6 text-center space-y-5">
        <div className="space-y-1.5 max-w-xs">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F4F3F0]">
            Your profile
          </h1>
          <p className="text-sm text-[#9B9892] leading-relaxed">
            Sign in with Google to claim a unique handle, upload song reels, and follow artists.
          </p>
        </div>
        <button
          onClick={onRequireAuth}
          className="px-6 py-2.5 rounded-xl bg-[#E6A960] text-[#0A0A0C] text-sm font-semibold hover:bg-[#F0B974] transition-colors"
        >
          Sign in with Google
        </button>
        <PWAInstallButton />
      </div>
    );
  }

  const isSelf = currentUser?.uid === profile.uid;
  const creatorReels = reels.filter((r) => r.authorId === profile.uid);

  const openEditor = () => {
    setEditUsername(profile.username);
    setEditName(profile.displayName);
    setEditBio(profile.bio);
    setEditGenres(profile.favoriteGenres);
    setEditError('');
    setEditing(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError('');
    setSaving(true);
    try {
      let latestUsername = profile.username;
      const normalized = normalizeUsernameInput(editUsername);
      if (normalized !== profile.username) {
        latestUsername = await changeUsername(profile.uid, profile.username, normalized);
      }
      await updateUserProfile(profile.uid, {
        displayName: editName.trim() || latestUsername,
        bio: editBio.trim(),
        avatarUrl: profile.avatarUrl,
        favoriteGenres: editGenres,
      });
      onProfileUpdated({
        ...profile,
        username: latestUsername,
        displayName: editName.trim() || latestUsername,
        bio: editBio.trim(),
        favoriteGenres: editGenres,
      });
      setEditing(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const toggleGenre = (genre: string) => {
    setEditGenres((prev) => {
      if (prev.includes(genre)) return prev.filter((g) => g !== genre);
      if (prev.length >= VALIDATION.maxFavoriteGenres) return prev;
      return [...prev, genre];
    });
  };

  return (
    <div className="h-full overflow-y-auto no-scrollbar vibeyy-ambient-bg">
      <div className="max-w-4xl mx-auto px-5 sm:px-8 pt-20 lg:pt-10 pb-16 space-y-10">
        {/* Back button when viewing another artist */}
        {!isSelf && (
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#9B9892] hover:text-[#F4F3F0] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to feed
          </button>
        )}

        {/* Profile Header */}
        <header className="flex flex-col sm:flex-row sm:items-start gap-6 pb-8 border-b border-white/[0.08]">
          {profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover border border-white/10 shrink-0"
            />
          ) : (
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-[#19191F] border border-white/10 flex items-center justify-center font-display text-3xl text-[#E6A960] shrink-0">
              {profile.displayName[0]?.toUpperCase() || 'V'}
            </div>
          )}

          <div className="flex-1 min-w-0 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0 space-y-0.5">
                <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F4F3F0] truncate">
                  {profile.displayName}
                </h1>
                <p className="text-sm text-[#9B9892] truncate">@{profile.username}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {isSelf ? (
                  <>
                    <button
                      onClick={openEditor}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1A1A20] border border-white/10 text-xs font-medium text-[#F4F3F0] hover:border-white/20 transition-colors whitespace-nowrap"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit profile
                    </button>
                    <button
                      onClick={() => void onSignOut()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-[#9B9892] hover:text-[#F4F3F0] hover:bg-white/[0.05] transition-colors whitespace-nowrap"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign out
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => onToggleFollow(profile)}
                    className={`px-5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      isFollowing
                        ? 'bg-white/10 text-[#F4F3F0] hover:bg-white/15'
                        : 'bg-[#E6A960] text-[#0A0A0C] hover:bg-[#F0B974]'
                    }`}
                  >
                    {isFollowing ? 'Following' : 'Follow'}
                  </button>
                )}
              </div>
            </div>

            {profile.bio && (
              <p className="text-sm text-[#C8C5BE] leading-relaxed max-w-xl">
                {profile.bio}
              </p>
            )}

            {/* Unboxed metadata row with tabular figures */}
            <div className="flex items-center flex-wrap gap-x-5 gap-y-2 text-sm">
              <span>
                <span className="font-mono tabular-nums font-medium text-[#F4F3F0]">
                  {formatCompactCount(profile.followersCount)}
                </span>{' '}
                <span className="text-[#9B9892] text-xs">followers</span>
              </span>
              <span>
                <span className="font-mono tabular-nums font-medium text-[#F4F3F0]">
                  {formatCompactCount(profile.followingCount)}
                </span>{' '}
                <span className="text-[#9B9892] text-xs">following</span>
              </span>
              <span>
                <span className="font-mono tabular-nums font-medium text-[#F4F3F0]">
                  {creatorReels.length}
                </span>{' '}
                <span className="text-[#9B9892] text-xs">reels</span>
              </span>
            </div>

            {profile.favoriteGenres.length > 0 && (
              <p className="text-xs text-[#8A8781]">
                {profile.favoriteGenres.join(' · ')}
              </p>
            )}

            {isSelf && (
              <div className="pt-1">
                <PWAInstallButton />
              </div>
            )}
          </div>
        </header>

        {/* Creator Reels Grid */}
        <section className="space-y-4">
          <h2 className="font-display text-base font-semibold text-[#F4F3F0]">
            Song reels
          </h2>

          {creatorReels.length === 0 ? (
            <div className="py-16 text-center space-y-1.5 border border-white/[0.06] rounded-2xl bg-[#111115]">
              <p className="text-sm text-[#C8C5BE]">No reels posted yet</p>
              <p className="text-xs text-[#7A7873]">
                {isSelf
                  ? 'Upload a video clip, share an Instagram reel, or craft a studio audio track.'
                  : 'Check back soon for new song releases.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {creatorReels.map((reel) => (
                <div key={reel.id} className="group space-y-2 relative">
                  <button
                    onClick={() => onSelectReel(reel.id)}
                    className="w-full text-left block focus:outline-none"
                  >
                    <div className="relative aspect-[9/16] rounded-xl overflow-hidden bg-[#141418] border border-white/[0.06]">
                      {reel.posterUrl ? (
                        <img
                          src={reel.posterUrl}
                          alt={reel.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Music2 className="w-8 h-8 text-[#E6A960]/40" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                      <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <div className="w-10 h-10 rounded-full bg-black/55 backdrop-blur-md border border-white/20 flex items-center justify-center">
                          <Play className="w-4 h-4 text-[#F4F3F0] ml-0.5" fill="currentColor" />
                        </div>
                      </div>
                      <div className="absolute left-3 bottom-2.5 inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-[#F4F3F0]/90">
                        <Heart className="w-3 h-3 text-[#E6A960]" />
                        {formatCompactCount(reel.likesCount)}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-start justify-between gap-2 px-0.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#F4F3F0] truncate">{reel.title}</p>
                      <p className="text-xs text-[#9B9892] truncate">{reel.genre}</p>
                    </div>
                    {isSelf && !reel.isCurated && (
                      <button
                        onClick={() => void onDeleteReel(reel)}
                        className="p-1.5 text-[#7A7873] hover:text-[#E07A7A] transition-colors shrink-0"
                        aria-label={`Delete ${reel.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Edit Profile Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setEditing(false)}
        >
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#141418] border border-white/10 p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#F4F3F0]">Edit profile</h2>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="p-1.5 text-[#9B9892] hover:text-[#F4F3F0]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#C8C5BE]">Username</label>
                <input
                  type="text"
                  value={editUsername}
                  onChange={(e) => setEditUsername(normalizeUsernameInput(e.target.value))}
                  maxLength={VALIDATION.usernameMax}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0B0B0E] border border-white/10 text-sm text-[#F4F3F0] focus:outline-none focus:border-[#E6A960]/60"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#C8C5BE]">Display name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value.slice(0, VALIDATION.displayNameMax))}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0B0B0E] border border-white/10 text-sm text-[#F4F3F0] focus:outline-none focus:border-[#E6A960]/60"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[#C8C5BE]">Bio</label>
                <textarea
                  rows={2}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value.slice(0, VALIDATION.bioMax))}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#0B0B0E] border border-white/10 text-sm text-[#F4F3F0] focus:outline-none focus:border-[#E6A960]/60 resize-none"
                />
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-[#C8C5BE]">Favorite genres</span>
                <div className="flex flex-wrap gap-1.5">
                  {GENRES.map((g) => {
                    const active = editGenres.includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => toggleGenre(g)}
                        className={`px-2.5 py-1 rounded text-xs transition-colors ${
                          active
                            ? 'bg-[#E6A960] text-[#0A0A0C] font-medium'
                            : 'bg-[#1D1D23] text-[#9B9892] hover:text-[#F4F3F0]'
                        }`}
                      >
                        {g}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {editError && <p className="text-xs text-[#E07A7A]">{editError}</p>}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-[#9B9892] hover:text-[#F4F3F0]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#E6A960] text-[#0A0A0C] text-xs font-semibold hover:bg-[#F0B974] disabled:opacity-50"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
