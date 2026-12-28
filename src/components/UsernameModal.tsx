import React, { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { checkUsernameAvailable, createProfileWithUsername } from '../lib/db';
import { normalizeUsernameInput } from '../lib/catalog';
import { GENRES, VALIDATION, type UserProfile } from '../types';

interface Props {
  uid: string;
  email: string;
  suggestedDisplayName: string;
  avatarUrl: string;
  onComplete: (profile: UserProfile) => void;
}

export const UsernameModal: React.FC<Props> = ({
  uid,
  email,
  suggestedDisplayName,
  avatarUrl,
  onComplete,
}) => {
  const initialSlug = normalizeUsernameInput(
    (suggestedDisplayName || email.split('@')[0] || 'listener').replace(/\s+/g, '.')
  );
  const [username, setUsername] = useState(
    initialSlug.length >= 3 ? initialSlug : `${initialSlug}music`.slice(0, 24)
  );
  const [displayName, setDisplayName] = useState(suggestedDisplayName || '');
  const [bio, setBio] = useState('');
  const [selectedGenres, setSelectedGenres] = useState<string[]>(['Indie', 'Lo-Fi']);
  const [availability, setAvailability] = useState<'idle' | 'checking' | 'available' | 'taken' | 'invalid'>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const clean = normalizeUsernameInput(username);
    if (clean.length < VALIDATION.usernameMin || !VALIDATION.usernameRegex.test(clean)) {
      setAvailability('invalid');
      return;
    }

    setAvailability('checking');
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const ok = await checkUsernameAvailable(clean);
        if (!cancelled) setAvailability(ok ? 'available' : 'taken');
      } catch {
        if (!cancelled) setAvailability('idle');
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username]);

  const toggleGenre = (genre: string) => {
    setSelectedGenres((prev) => {
      if (prev.includes(genre)) return prev.filter((g) => g !== genre);
      if (prev.length >= VALIDATION.maxFavoriteGenres) return prev;
      return [...prev, genre];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const clean = normalizeUsernameInput(username);
    if (clean.length < VALIDATION.usernameMin) {
      setError('Choose a username with at least 3 characters.');
      return;
    }
    if (availability === 'taken') {
      setError('That username is already reserved. Try another.');
      return;
    }

    setSubmitting(true);
    try {
      const profile = await createProfileWithUsername({
        uid,
        email,
        username: clean,
        displayName: displayName.trim() || clean,
        bio: bio.trim(),
        avatarUrl,
        favoriteGenres: selectedGenres,
      });
      onComplete(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your username.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 overflow-y-auto">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-md rounded-2xl bg-[#131317] border border-white/10 p-7 space-y-6 my-auto"
      >
        <div className="flex items-center gap-4">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={displayName || 'Profile'}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border border-white/10 shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-[#1F1F26] border border-white/10 flex items-center justify-center font-display text-lg text-[#E6A960] shrink-0">
              {(displayName || username || 'V')[0].toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="font-display text-xl font-semibold tracking-tight text-[#F4F3F0]">
              Claim your handle
            </h2>
            <p className="text-xs text-[#9B9892] truncate">
              Choose how listeners will find you on Vibeyy
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="vibeyy-username" className="block text-xs font-medium text-[#C8C5BE]">
              Username
            </label>
            <div className="relative flex items-center">
              <span className="absolute left-3.5 text-sm text-[#7A7873] select-none">@</span>
              <input
                id="vibeyy-username"
                type="text"
                autoComplete="off"
                autoFocus
                value={username}
                onChange={(e) => setUsername(normalizeUsernameInput(e.target.value))}
                placeholder="your.handle"
                maxLength={VALIDATION.usernameMax}
                className="w-full pl-8 pr-10 py-2.5 rounded-lg bg-[#0B0B0E] border border-white/10 text-sm text-[#F4F3F0] placeholder:text-[#5F5D59] focus:outline-none focus:border-[#E6A960]/70 transition-colors"
              />
              <span className="absolute right-3 flex items-center">
                {availability === 'checking' && (
                  <Loader2 className="w-4 h-4 text-[#9B9892] animate-spin" />
                )}
                {availability === 'available' && (
                  <Check className="w-4 h-4 text-[#8AB88E]" />
                )}
              </span>
            </div>
            <p className="text-[11px] min-h-[16px]">
              {availability === 'invalid' && (
                <span className="text-[#9B9892]">3–24 chars: lowercase letters, numbers, dots, underscores.</span>
              )}
              {availability === 'taken' && (
                <span className="text-[#E07A7A]">@{username} is already taken.</span>
              )}
              {availability === 'available' && (
                <span className="text-[#8AB88E]">@{username} is available.</span>
              )}
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="vibeyy-display" className="block text-xs font-medium text-[#C8C5BE]">
              Display name
            </label>
            <input
              id="vibeyy-display"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value.slice(0, VALIDATION.displayNameMax))}
              placeholder="Your name or artist moniker"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0B0E] border border-white/10 text-sm text-[#F4F3F0] placeholder:text-[#5F5D59] focus:outline-none focus:border-[#E6A960]/70 transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="vibeyy-bio" className="block text-xs font-medium text-[#C8C5BE]">
              Short bio <span className="text-[#7A7873] font-normal">(optional)</span>
            </label>
            <textarea
              id="vibeyy-bio"
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value.slice(0, VALIDATION.bioMax))}
              placeholder="What kind of sounds do you post or collect?"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0B0B0E] border border-white/10 text-sm text-[#F4F3F0] placeholder:text-[#5F5D59] focus:outline-none focus:border-[#E6A960]/70 transition-colors resize-none"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#C8C5BE]">Sounds you love</span>
              <span className="font-mono tabular-nums text-[#7A7873]">
                {selectedGenres.length}/{VALIDATION.maxFavoriteGenres}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {GENRES.map((genre) => {
                const active = selectedGenres.includes(genre);
                return (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => toggleGenre(genre)}
                    className={`px-3 py-1.5 rounded-md text-xs transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#E6A960] text-[#0A0A0C] font-medium'
                        : 'bg-[#1B1B20] text-[#B0ADA7] hover:text-[#F4F3F0] hover:bg-[#232329]'
                    }`}
                  >
                    {genre}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {error && (
          <p className="text-xs text-[#E07A7A] leading-relaxed">{error}</p>
        )}

        <button
          type="submit"
          disabled={submitting || availability === 'taken' || availability === 'invalid' || availability === 'checking'}
          className="w-full py-3 rounded-xl bg-[#E6A960] text-[#0A0A0C] text-sm font-semibold hover:bg-[#F0B974] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
          {submitting ? 'Creating profile...' : 'Continue to Vibeyy'}
        </button>
      </form>
    </div>
  );
};
