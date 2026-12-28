import React, { useMemo, useState } from 'react';
import { Heart, Music2, Play, Search, X } from 'lucide-react';
import { formatCompactCount, formatDuration } from '../lib/catalog';
import { GENRES, type Genre, type Reel, type UserProfile } from '../types';

interface Props {
  reels: Reel[];
  creators: UserProfile[];
  followingIds: Set<string>;
  currentUserId?: string;
  onSelectReel: (reelId: string) => void;
  onSelectCreator: (uid: string) => void;
  onToggleFollow: (creator: UserProfile) => void;
}

export const DiscoverView: React.FC<Props> = ({
  reels,
  creators,
  followingIds,
  currentUserId,
  onSelectReel,
  onSelectCreator,
  onToggleFollow,
}) => {
  const [query, setQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<Genre | 'All'>('All');

  const filteredReels = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reels.filter((reel) => {
      if (selectedGenre !== 'All' && reel.genre !== selectedGenre) return false;
      if (!q) return true;
      return (
        reel.title.toLowerCase().includes(q) ||
        reel.artistName.toLowerCase().includes(q) ||
        reel.authorUsername.toLowerCase().includes(q) ||
        reel.genre.toLowerCase().includes(q) ||
        reel.caption.toLowerCase().includes(q)
      );
    });
  }, [reels, query, selectedGenre]);

  const filteredCreators = useMemo(() => {
    const q = query.trim().toLowerCase();
    return creators
      .filter((c) => {
        if (!q) return true;
        return (
          c.displayName.toLowerCase().includes(q) ||
          c.username.toLowerCase().includes(q) ||
          c.bio.toLowerCase().includes(q)
        );
      })
      .slice(0, 8);
  }, [creators, query]);

  return (
    <div className="h-full overflow-y-auto no-scrollbar vibeyy-ambient-bg">
      <div className="max-w-5xl mx-auto px-5 sm:px-8 pt-20 lg:pt-10 pb-16 space-y-10">
        {/* Heading + Search */}
        <header className="space-y-5">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#F4F3F0]">
              Discover
            </h1>
            <p className="text-sm text-[#9B9892]">
              Explore short song reels by genre, mood, and independent creator.
            </p>
          </div>

          <div className="relative max-w-xl">
            <Search className="w-4 h-4 text-[#7A7873] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search songs, artists, or @handles..."
              className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#131317] border border-white/[0.08] text-sm text-[#F4F3F0] placeholder:text-[#6D6B66] focus:outline-none focus:border-[#E6A960]/60 transition-colors"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#7A7873] hover:text-[#F4F3F0]"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Interactive Genre Filter Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {(['All', ...GENRES] as const).map((genre) => {
              const active = selectedGenre === genre;
              return (
                <button
                  key={genre}
                  onClick={() => setSelectedGenre(genre)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#E6A960] text-[#0A0A0C]'
                      : 'bg-[#141418] text-[#A4A19B] hover:text-[#F4F3F0] hover:bg-[#1D1D23]'
                  }`}
                >
                  {genre}
                </button>
              );
            })}
          </div>
        </header>

        {/* Creators Row */}
        {filteredCreators.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-base font-semibold text-[#F4F3F0]">
                Artists to hear
              </h2>
              <span className="text-xs font-mono tabular-nums text-[#7A7873]">
                {filteredCreators.length}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {filteredCreators.map((creator) => {
                const isSelf = creator.uid === currentUserId;
                const isFollowing = followingIds.has(creator.uid);
                return (
                  <div
                    key={creator.uid}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#131317] border border-white/[0.06] hover:border-white/[0.14] transition-colors"
                  >
                    <button
                      onClick={() => onSelectCreator(creator.uid)}
                      className="flex items-center gap-3 min-w-0 text-left flex-1"
                    >
                      {creator.avatarUrl ? (
                        <img
                          src={creator.avatarUrl}
                          alt={creator.displayName}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-full object-cover border border-white/10 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-[#1E1E24] flex items-center justify-center text-sm font-medium text-[#E6A960] shrink-0">
                          {creator.displayName[0]?.toUpperCase() || 'V'}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#F4F3F0] truncate">
                          {creator.displayName}
                        </p>
                        <p className="text-xs text-[#9B9892] truncate">
                          @{creator.username}
                        </p>
                      </div>
                    </button>
                    {!isSelf && (
                      <button
                        onClick={() => onToggleFollow(creator)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                          isFollowing
                            ? 'bg-white/10 text-[#D0CEC8] hover:bg-white/15'
                            : 'bg-[#E6A960]/15 text-[#E6A960] hover:bg-[#E6A960] hover:text-[#0A0A0C]'
                        }`}
                      >
                        {isFollowing ? 'Following' : 'Follow'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Reels Grid */}
        <section className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-base font-semibold text-[#F4F3F0]">
              {selectedGenre === 'All' ? 'Curated reels' : `${selectedGenre} reels`}
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#7A7873]">
              {filteredReels.length} {filteredReels.length === 1 ? 'track' : 'tracks'}
            </span>
          </div>

          {filteredReels.length === 0 ? (
            <div className="py-20 text-center space-y-2 border-t border-white/[0.06]">
              <p className="text-sm text-[#C8C5BE]">No reels matched your search.</p>
              <button
                onClick={() => {
                  setQuery('');
                  setSelectedGenre('All');
                }}
                className="text-xs text-[#E6A960] hover:text-[#F0B974] transition-colors"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {filteredReels.map((reel) => (
                <button
                  key={reel.id}
                  onClick={() => onSelectReel(reel.id)}
                  className="group text-left space-y-2.5 focus:outline-none"
                >
                  <div className="relative aspect-[9/16] rounded-xl overflow-hidden bg-[#141418] border border-white/[0.06]">
                    {reel.posterUrl ? (
                      <img
                        src={reel.posterUrl}
                        alt={reel.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-out"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#18181E]">
                        <Music2 className="w-8 h-8 text-[#E6A960]/40" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                      <div className="w-11 h-11 rounded-full bg-black/55 backdrop-blur-md border border-white/20 flex items-center justify-center">
                        <Play className="w-4 h-4 text-[#F4F3F0] ml-0.5" fill="currentColor" />
                      </div>
                    </div>
                    <div className="absolute left-3 right-3 bottom-2.5 flex items-center justify-between text-[11px] text-[#F4F3F0]/90 font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Heart className="w-3 h-3 text-[#E6A960]" />
                        {formatCompactCount(reel.likesCount)}
                      </span>
                      <span>{formatDuration(reel.durationSec)}</span>
                    </div>
                  </div>
                  <div className="space-y-0.5 px-0.5 min-w-0">
                    <p className="text-sm font-medium text-[#F4F3F0] truncate group-hover:text-[#E6A960] transition-colors">
                      {reel.title}
                    </p>
                    <p className="text-xs text-[#9B9892] truncate">
                      {reel.artistName} · {reel.genre}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
