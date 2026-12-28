import React, { useEffect, useRef, useState } from 'react';
import {
  Disc3,
  ExternalLink,
  Heart,
  Loader2,
  MessageCircle,
  Music,
  Pause,
  Play,
  Share2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  formatCompactCount,
  formatDuration,
  getInstagramEmbedUrl,
} from '../lib/catalog';
import type { Reel } from '../types';

interface Props {
  reel: Reel;
  isActive: boolean;
  shouldPreload: boolean;
  isMuted: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  isFollowing: boolean;
  isSelf: boolean;
  onToggleMute: () => void;
  onTogglePlay: () => void;
  onToggleLike: () => void;
  onOpenComments: () => void;
  onShare: () => void;
  onOpenCreator: () => void;
  onToggleFollow: () => void;
}

export const ReelSlide: React.FC<Props> = React.memo(
  ({
    reel,
    isActive,
    shouldPreload,
    isMuted,
    isPlaying,
    isLiked,
    isFollowing,
    isSelf,
    onToggleMute,
    onTogglePlay,
    onToggleLike,
    onOpenComments,
    onShare,
    onOpenCreator,
    onToggleFollow,
  }) => {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const lastTapRef = useRef<number>(0);
    const [videoReady, setVideoReady] = useState(false);
    const [videoError, setVideoError] = useState(false);
    const [buffering, setBuffering] = useState(false);
    const [progress, setProgress] = useState(0);
    const [heartBurst, setHeartBurst] = useState(false);
    const [posterFailed, setPosterFailed] = useState(false);

    // Sync HTML5 video playback for uploaded/direct videos
    useEffect(() => {
      const video = videoRef.current;
      if (!video || reel.mediaType !== 'video' || !reel.videoUrl) return;

      video.muted = isMuted;
      if (isActive && isPlaying) {
        const playPromise = video.play();
        if (playPromise !== undefined) {
          playPromise.catch(() => {
            // Browser autoplay policy blocked unmuted play; fallback muted silently
            video.muted = true;
            void video.play().catch(() => {});
          });
        }
      } else {
        video.pause();
        if (!isActive) {
          video.currentTime = 0;
          setProgress(0);
        }
      }
    }, [isActive, isPlaying, isMuted, reel.mediaType, reel.videoUrl]);

    // Smooth progress bar timer for Studio visual reels
    useEffect(() => {
      if (reel.mediaType !== 'studio' || !isActive || !isPlaying) {
        if (!isActive) setProgress(0);
        return;
      }
      const durationMs = Math.max(8, reel.durationSec || 30) * 1000;
      const startOffset = (progress / 100) * durationMs;
      const startedAt = performance.now() - startOffset;
      let rafId = 0;

      const tick = (now: number) => {
        const elapsed = (now - startedAt) % durationMs;
        setProgress((elapsed / durationMs) * 100);
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
      return () => window.cancelAnimationFrame(rafId);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isActive, isPlaying, reel.mediaType, reel.durationSec]);

    const handleSurfaceTap = () => {
      if (reel.mediaType === 'instagram') return;
      const now = Date.now();
      if (now - lastTapRef.current < 260) {
        if (!isLiked) onToggleLike();
        setHeartBurst(false);
        window.requestAnimationFrame(() => setHeartBurst(true));
        window.setTimeout(() => setHeartBurst(false), 680);
      } else {
        onTogglePlay();
      }
      lastTapRef.current = now;
    };

    const igEmbedUrl =
      reel.mediaType === 'instagram' && reel.instagramUrl
        ? getInstagramEmbedUrl(reel.instagramUrl)
        : null;

    return (
      <article className="relative w-full h-full overflow-hidden bg-[#0E0E12] select-none flex items-center justify-center">
        {/* Media Canvas */}
        {reel.mediaType === 'video' && reel.videoUrl && !videoError ? (
          <div className="relative w-full h-full" onClick={handleSurfaceTap}>
            {/* Static poster prevents layout shift while video initializes */}
            {reel.posterUrl && !posterFailed && !videoReady && (
              <img
                src={reel.posterUrl}
                alt={reel.title}
                referrerPolicy="no-referrer"
                onError={() => setPosterFailed(true)}
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}
            <video
              ref={videoRef}
              src={isActive || shouldPreload ? reel.videoUrl : undefined}
              poster={reel.posterUrl || undefined}
              preload={isActive ? 'auto' : shouldPreload ? 'metadata' : 'none'}
              playsInline
              loop
              muted={isMuted}
              onCanPlay={() => {
                setVideoReady(true);
                setBuffering(false);
              }}
              onWaiting={() => setBuffering(true)}
              onPlaying={() => setBuffering(false)}
              onError={() => setVideoError(true)}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (v.duration > 0) setProgress((v.currentTime / v.duration) * 100);
              }}
              className={`w-full h-full object-cover transition-opacity duration-300 ${
                videoReady ? 'opacity-100' : 'opacity-0'
              }`}
            />
            {buffering && isActive && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none bg-black/20">
                <Loader2 className="w-7 h-7 text-[#E6A960] animate-spin" />
              </div>
            )}
          </div>
        ) : reel.mediaType === 'instagram' && igEmbedUrl ? (
          <div className="relative w-full h-full flex flex-col items-center justify-center bg-[#0C0C10]">
            {reel.posterUrl && !posterFailed && (
              <img
                src={reel.posterUrl}
                alt={reel.title}
                referrerPolicy="no-referrer"
                onError={() => setPosterFailed(true)}
                className="absolute inset-0 w-full h-full object-cover opacity-20 blur-xl scale-110 pointer-events-none"
              />
            )}
            <div className="relative z-10 w-full max-w-[390px] h-[72%] max-h-[620px] px-4 flex flex-col items-center justify-center">
              <div className="w-full h-full rounded-xl overflow-hidden bg-[#141418] border border-white/10">
                <iframe
                  src={igEmbedUrl}
                  title={reel.title}
                  className="w-full h-full border-0 bg-[#141418]"
                  allow="autoplay; encrypted-media; picture-in-picture"
                  loading={isActive ? 'eager' : 'lazy'}
                />
              </div>
              <a
                href={reel.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#E6A960] hover:text-[#F0B974] transition-colors"
              >
                Open original on Instagram
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        ) : (
          /* Studio Visual Song Reel (Editorial Photography + Web Audio Loop) */
          <div className="relative w-full h-full cursor-pointer" onClick={handleSurfaceTap}>
            {reel.posterUrl && !posterFailed ? (
              <img
                src={reel.posterUrl}
                alt={`${reel.title} by ${reel.artistName}`}
                referrerPolicy="no-referrer"
                loading={isActive || shouldPreload ? 'eager' : 'lazy'}
                onError={() => setPosterFailed(true)}
                className={`w-full h-full object-cover ${
                  isActive && isPlaying ? 'animate-ken-burns' : ''
                }`}
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#1C1A17] via-[#101014] to-[#0A0A0C] flex items-center justify-center">
                <Music className="w-12 h-12 text-[#E6A960]/40" />
              </div>
            )}

            {/* Subtle editorial film vignette */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(ellipse at center, transparent 42%, rgba(0,0,0,0.48) 100%)',
              }}
            />
          </div>
        )}

        {/* Measured Bottom Contrast Scrim (keeps video uncluttered above) */}
        <div className="absolute inset-x-0 bottom-0 h-[44%] bg-gradient-to-t from-black/85 via-black/38 to-transparent pointer-events-none" />
        {/* Delicate Top Scrim for floating header legibility */}
        <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/60 to-transparent pointer-events-none" />

        {/* Subtle Play/Pause Feedback Center Icon */}
        {reel.mediaType !== 'instagram' && !isPlaying && isActive && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-14 h-14 rounded-full bg-black/50 backdrop-blur-md border border-white/15 flex items-center justify-center">
              <Play className="w-6 h-6 text-[#F4F3F0] ml-0.5" fill="currentColor" />
            </div>
          </div>
        )}

        {/* Double-Tap Heart Burst */}
        {heartBurst && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
            <Heart
              className="w-20 h-20 text-[#E05A5A] drop-shadow-lg animate-like-pop"
              fill="currentColor"
            />
          </div>
        )}

        {/* Compact Right-Side Action Rail (minimal, thumb-friendly, never covers center) */}
        <div className="absolute right-3 sm:right-4 bottom-8 z-20 flex flex-col items-center gap-4">
          <button
            onClick={onToggleLike}
            className="flex flex-col items-center gap-1 min-w-[44px] min-h-[44px] justify-center group"
            aria-label={isLiked ? 'Unlike reel' : 'Like reel'}
          >
            <Heart
              className={`w-6 h-6 transition-transform duration-150 group-active:scale-90 drop-shadow ${
                isLiked ? 'text-[#E05A5A]' : 'text-[#F4F3F0]/90 group-hover:text-white'
              }`}
              fill={isLiked ? 'currentColor' : 'none'}
              strokeWidth={1.8}
            />
            <span className="font-mono tabular-nums text-[11px] font-medium text-[#F4F3F0]/90 drop-shadow">
              {formatCompactCount(reel.likesCount)}
            </span>
          </button>

          <button
            onClick={onOpenComments}
            className="flex flex-col items-center gap-1 min-w-[44px] min-h-[44px] justify-center group"
            aria-label="Open comments"
          >
            <MessageCircle
              className="w-6 h-6 text-[#F4F3F0]/90 group-hover:text-white group-active:scale-90 transition-transform drop-shadow"
              strokeWidth={1.8}
            />
            <span className="font-mono tabular-nums text-[11px] font-medium text-[#F4F3F0]/90 drop-shadow">
              {formatCompactCount(reel.commentsCount)}
            </span>
          </button>

          <button
            onClick={onShare}
            className="flex flex-col items-center gap-1 min-w-[44px] min-h-[44px] justify-center group"
            aria-label="Share reel"
          >
            <Share2
              className="w-5 h-5 text-[#F4F3F0]/90 group-hover:text-white group-active:scale-90 transition-transform drop-shadow"
              strokeWidth={1.8}
            />
            <span className="font-mono tabular-nums text-[11px] font-medium text-[#F4F3F0]/90 drop-shadow">
              {formatCompactCount(reel.sharesCount)}
            </span>
          </button>

          {reel.mediaType !== 'instagram' && (
            <button
              onClick={onToggleMute}
              className="flex items-center justify-center w-10 h-10 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-[#F4F3F0] hover:bg-black/65 transition-colors"
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4" strokeWidth={1.8} />
              ) : (
                <Volume2 className="w-4 h-4 text-[#E6A960]" strokeWidth={1.8} />
              )}
            </button>
          )}

          {/* Subtle spinning disc showing active music state */}
          <button
            onClick={onOpenCreator}
            aria-label={`View ${reel.authorUsername}'s profile`}
            className={`w-9 h-9 rounded-full overflow-hidden border border-white/25 bg-[#16161B] flex items-center justify-center ${
              isActive && isPlaying && reel.mediaType !== 'instagram' ? 'animate-vinyl-spin' : ''
            }`}
          >
            {reel.posterUrl && !posterFailed ? (
              <img
                src={reel.posterUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <Disc3 className="w-4 h-4 text-[#E6A960]" />
            )}
          </button>
        </div>

        {/* Minimal Bottom Track Info (zero boxes, zero pills, unboxed typography) */}
        <div className="absolute left-4 right-[74px] bottom-6 z-20 space-y-2 pb-safe">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={onOpenCreator}
              className="flex items-center gap-2 min-w-0 group text-left"
            >
              {reel.authorAvatarUrl ? (
                <img
                  src={reel.authorAvatarUrl}
                  alt={reel.authorDisplayName}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full object-cover border border-white/25 shrink-0"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-[#1C1C22] border border-white/20 flex items-center justify-center text-[11px] font-medium text-[#E6A960] shrink-0">
                  {reel.authorDisplayName[0]?.toUpperCase() || 'V'}
                </div>
              )}
              <span className="text-sm font-medium text-[#F4F3F0] group-hover:underline truncate">
                @{reel.authorUsername}
              </span>
            </button>

            {!isSelf && (
              <button
                onClick={onToggleFollow}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isFollowing
                    ? 'text-[#D0CEC8] bg-white/10 hover:bg-white/15'
                    : 'text-[#0A0A0C] bg-[#E6A960] hover:bg-[#F0B974]'
                }`}
              >
                {isFollowing ? 'Following' : 'Follow'}
              </button>
            )}
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center gap-2 min-w-0">
              {reel.mediaType !== 'instagram' && (
                <button
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="text-[#E6A960] hover:text-[#F0B974] shrink-0"
                >
                  {isPlaying ? (
                    <Pause className="w-3.5 h-3.5" fill="currentColor" />
                  ) : (
                    <Play className="w-3.5 h-3.5" fill="currentColor" />
                  )}
                </button>
              )}
              <h2 className="font-display text-base sm:text-lg font-semibold tracking-tight text-[#F4F3F0] truncate">
                {reel.title}
              </h2>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-[#D5D2CB] truncate">
              <span className="truncate">{reel.artistName}</span>
              <span aria-hidden="true" className="text-white/35">·</span>
              <span>{reel.genre}</span>
              <span aria-hidden="true" className="text-white/35">·</span>
              <span className="font-mono tabular-nums">{formatDuration(reel.durationSec)}</span>
              {!isMuted && isActive && isPlaying && reel.mediaType !== 'instagram' && (
                <>
                  <span aria-hidden="true" className="text-white/35">·</span>
                  <span className="inline-flex items-end gap-[2px] h-2.5 shrink-0" aria-hidden="true">
                    <span className="w-[2px] h-full bg-[#E6A960] animate-eq-bar" style={{ animationDelay: '0ms' }} />
                    <span className="w-[2px] h-full bg-[#E6A960] animate-eq-bar" style={{ animationDelay: '180ms' }} />
                    <span className="w-[2px] h-full bg-[#E6A960] animate-eq-bar" style={{ animationDelay: '340ms' }} />
                  </span>
                </>
              )}
            </div>
          </div>

          {reel.caption && (
            <p className="text-xs text-[#C7C4BC] line-clamp-2 leading-relaxed max-w-[92%]">
              {reel.caption}
            </p>
          )}
        </div>

        {/* Hairline bottom progress track */}
        {reel.mediaType !== 'instagram' && (
          <div className="absolute inset-x-0 bottom-0 h-[2px] bg-white/10 z-30 pointer-events-none">
            <div
              className="h-full bg-[#E6A960] transition-[width] duration-100 ease-linear"
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
        )}
      </article>
    );
  }
);

ReelSlide.displayName = 'ReelSlide';
