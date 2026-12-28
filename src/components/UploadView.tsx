import React, { useEffect, useState } from 'react';
import {
  Check,
  ExternalLink,
  Film,
  Instagram,
  Loader2,
  Music,
  Share2,
  Upload,
} from 'lucide-react';
import {
  STUDIO_COVERS,
  extractInstagramUrl,
  getInstagramEmbedUrl,
} from '../lib/catalog';
import { createReel, uploadVideoToStorage } from '../lib/db';
import { PWAInstallButton } from './PWAInstallButton';
import {
  GENRES,
  VALIDATION,
  type AudioPreset,
  type Genre,
  type MediaType,
  type Reel,
  type SharedPayload,
  type UserProfile,
} from '../types';

interface Props {
  currentUser: UserProfile | null;
  sharedPayload: SharedPayload | null;
  onClearSharedPayload: () => void;
  onRequireAuth: (reason: string) => void;
  onPublished: (reel: Reel) => void;
}

export const UploadView: React.FC<Props> = ({
  currentUser,
  sharedPayload,
  onClearSharedPayload,
  onRequireAuth,
  onPublished,
}) => {
  const [mode, setMode] = useState<MediaType>(sharedPayload ? 'instagram' : 'studio');
  const [title, setTitle] = useState('');
  const [artistName, setArtistName] = useState(currentUser?.displayName || '');
  const [caption, setCaption] = useState('');
  const [genre, setGenre] = useState<Genre>('Lo-Fi');
  const [bpm, setBpm] = useState(92);
  const [durationSec, setDurationSec] = useState(30);

  // Studio preset state
  const [selectedCoverId, setSelectedCoverId] = useState(STUDIO_COVERS[0].id);

  // Video upload state
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  // Instagram import state
  const [instagramInput, setInstagramInput] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Pre-fill when launched from Android native Share menu
  useEffect(() => {
    if (!sharedPayload) return;
    setMode('instagram');
    const extracted =
      sharedPayload.instagramUrl ||
      extractInstagramUrl(sharedPayload.url) ||
      extractInstagramUrl(sharedPayload.text) ||
      '';
    if (extracted) setInstagramInput(extracted);
    if (sharedPayload.title && !title) {
      setTitle(sharedPayload.title.slice(0, VALIDATION.titleMax));
    }
    if (sharedPayload.text && !caption) {
      setCaption(sharedPayload.text.slice(0, VALIDATION.captionMax));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedPayload]);

  useEffect(() => {
    if (currentUser && !artistName) {
      setArtistName(currentUser.displayName);
    }
  }, [currentUser, artistName]);

  const activeStudioCover =
    STUDIO_COVERS.find((c) => c.id === selectedCoverId) || STUDIO_COVERS[0];

  const validInstagramUrl = extractInstagramUrl(instagramInput);
  const previewEmbedUrl = validInstagramUrl ? getInstagramEmbedUrl(validInstagramUrl) : null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      setError('Please select a valid video file (MP4, WebM, or MOV).');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setError('Keep video files under 50 MB for smooth reel streaming.');
      return;
    }
    setError('');
    setVideoFile(file);
    if (!title) {
      setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, VALIDATION.titleMax));
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth('Sign in with Google to publish a song reel to Vibeyy.');
      return;
    }
    setError('');

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Give your song reel a track title.');
      return;
    }

    let finalVideoUrl = '';
    let finalInstagramUrl = '';
    let finalPosterUrl = activeStudioCover.posterUrl;
    let finalPreset: AudioPreset = 'none';

    setSubmitting(true);
    try {
      if (mode === 'video') {
        if (videoFile) {
          setUploadProgress(5);
          try {
            finalVideoUrl = await uploadVideoToStorage(videoFile, currentUser.uid, (pct) => {
              setUploadProgress(pct);
            });
          } catch {
            throw new Error(
              'Video storage upload is unavailable in this environment. Paste a direct HTTPS MP4/WebM link or publish a Studio Reel instead.'
            );
          } finally {
            setUploadProgress(null);
          }
        } else {
          const trimmed = videoUrlInput.trim();
          if (!trimmed.startsWith('https://')) {
            throw new Error('Select a video file or enter a direct HTTPS video URL.');
          }
          finalVideoUrl = trimmed;
        }
        finalPreset = 'none';
      } else if (mode === 'instagram') {
        const cleanIg = extractInstagramUrl(instagramInput);
        if (!cleanIg) {
          throw new Error('Paste a valid Instagram Reel link (instagram.com/reel/...).');
        }
        finalInstagramUrl = cleanIg;
        finalPreset = 'none';
      } else {
        finalPosterUrl = activeStudioCover.posterUrl;
        finalPreset = activeStudioCover.preset;
      }

      const reel = await createReel(currentUser, {
        title: cleanTitle,
        artistName: artistName.trim() || currentUser.displayName,
        caption: caption.trim(),
        genre,
        durationSec,
        bpm,
        mediaType: mode,
        videoUrl: finalVideoUrl,
        instagramUrl: finalInstagramUrl,
        posterUrl: finalPosterUrl,
        audioPreset: finalPreset,
      });

      onClearSharedPayload();
      onPublished(reel);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish your reel.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto no-scrollbar vibeyy-ambient-bg">
      <div className="max-w-5xl mx-auto px-5 sm:px-8 pt-20 lg:pt-10 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left: Form */}
          <form onSubmit={(e) => void handlePublish(e)} className="lg:col-span-7 space-y-7">
            <header className="space-y-1.5">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#F4F3F0]">
                {sharedPayload ? 'Shared to Vibeyy' : 'Post a song reel'}
              </h1>
              <p className="text-sm text-[#9B9892]">
                Upload a video clip, import an Instagram reel, or craft a studio audio reel.
              </p>
            </header>

            {sharedPayload && (
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#E6A960]/10 border border-[#E6A960]/25 text-xs text-[#E8D5BA]">
                <Check className="w-4 h-4 text-[#E6A960] shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  Received from your device share menu. Add the track title and genre, then publish straight to the feed.
                </span>
              </div>
            )}

            {/* Mode Segmented Control */}
            <div className="inline-flex p-1 rounded-xl bg-[#141418] border border-white/[0.06]">
              {[
                { id: 'studio' as const, label: 'Studio Audio', icon: Music },
                { id: 'video' as const, label: 'Video Upload', icon: Film },
                { id: 'instagram' as const, label: 'Instagram Reel', icon: Instagram },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setMode(tab.id);
                      setError('');
                    }}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#23232A] text-[#F4F3F0]'
                        : 'text-[#9B9892] hover:text-[#F4F3F0]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Mode-Specific Source Controls */}
            {mode === 'studio' && (
              <div className="space-y-3">
                <span className="block text-xs font-medium text-[#C8C5BE]">
                  Visual & audio mood
                </span>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {STUDIO_COVERS.map((cover) => {
                    const active = cover.id === selectedCoverId;
                    return (
                      <button
                        key={cover.id}
                        type="button"
                        onClick={() => {
                          setSelectedCoverId(cover.id);
                          setGenre(cover.defaultGenre);
                          setBpm(cover.defaultBpm);
                        }}
                        className={`relative aspect-[9/16] rounded-lg overflow-hidden border transition-all ${
                          active
                            ? 'border-[#E6A960] ring-1 ring-[#E6A960]/40'
                            : 'border-white/[0.08] opacity-70 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={cover.posterUrl}
                          alt={cover.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/85 to-transparent">
                          <span className="text-[10px] font-medium text-[#F4F3F0] block truncate">
                            {cover.label}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {mode === 'video' && (
              <div className="space-y-4">
                <label className="flex flex-col items-center justify-center gap-2 py-8 px-4 rounded-xl border border-dashed border-white/15 bg-[#131317] hover:border-[#E6A960]/50 transition-colors cursor-pointer text-center">
                  <Upload className="w-5 h-5 text-[#E6A960]" />
                  <span className="text-sm font-medium text-[#F4F3F0]">
                    {videoFile ? videoFile.name : 'Choose a vertical video file'}
                  </span>
                  <span className="text-xs text-[#7A7873]">
                    MP4, WebM, or MOV · up to 50 MB
                  </span>
                  <input
                    type="file"
                    accept="video/*"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                <div className="space-y-1.5">
                  <label htmlFor="video-url" className="block text-xs font-medium text-[#C8C5BE]">
                    Or paste a direct HTTPS video URL
                  </label>
                  <input
                    id="video-url"
                    type="url"
                    value={videoUrlInput}
                    onChange={(e) => {
                      setVideoUrlInput(e.target.value);
                      if (e.target.value) setVideoFile(null);
                    }}
                    placeholder="https://example.com/clip.mp4"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#131317] border border-white/[0.08] text-sm text-[#F4F3F0] placeholder:text-[#66645F] focus:outline-none focus:border-[#E6A960]/60"
                  />
                </div>
              </div>
            )}

            {mode === 'instagram' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="ig-url" className="block text-xs font-medium text-[#C8C5BE]">
                    Instagram Reel URL
                  </label>
                  <input
                    id="ig-url"
                    type="url"
                    value={instagramInput}
                    onChange={(e) => setInstagramInput(e.target.value)}
                    placeholder="https://www.instagram.com/reel/..."
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#131317] border border-white/[0.08] text-sm text-[#F4F3F0] placeholder:text-[#66645F] focus:outline-none focus:border-[#E6A960]/60"
                  />
                  {instagramInput && !validInstagramUrl && (
                    <p className="text-[11px] text-[#E07A7A]">
                      Enter a valid instagram.com/reel/ or /p/ URL.
                    </p>
                  )}
                </div>

                {/* Honest Android Native Share Menu guidance */}
                <div className="p-4 rounded-xl bg-[#131317] border border-white/[0.07] space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#F4F3F0]">
                    <Share2 className="w-3.5 h-3.5 text-[#E6A960]" />
                    Share directly from Instagram on Android
                  </div>
                  <p className="text-xs text-[#9B9892] leading-relaxed">
                    Install Vibeyy as an app on Android Chrome or Edge. Once installed, Vibeyy registers in Android’s native Share menu so you can tap <span className="text-[#D8D5CF]">Share → Vibeyy</span> on any Instagram Reel to open it right here.
                  </p>
                  <PWAInstallButton />
                </div>
              </div>
            )}

            {/* Track Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="track-title" className="block text-xs font-medium text-[#C8C5BE]">
                  Song title
                </label>
                <input
                  id="track-title"
                  type="text"
                  maxLength={VALIDATION.titleMax}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Midnight Echo"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#131317] border border-white/[0.08] text-sm text-[#F4F3F0] placeholder:text-[#66645F] focus:outline-none focus:border-[#E6A960]/60"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="track-artist" className="block text-xs font-medium text-[#C8C5BE]">
                  Artist
                </label>
                <input
                  id="track-artist"
                  type="text"
                  maxLength={VALIDATION.artistNameMax}
                  value={artistName}
                  onChange={(e) => setArtistName(e.target.value)}
                  placeholder={currentUser?.displayName || 'Artist name'}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#131317] border border-white/[0.08] text-sm text-[#F4F3F0] placeholder:text-[#66645F] focus:outline-none focus:border-[#E6A960]/60"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5 col-span-2 sm:col-span-1">
                <label htmlFor="track-genre" className="block text-xs font-medium text-[#C8C5BE]">
                  Genre
                </label>
                <select
                  id="track-genre"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value as Genre)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#131317] border border-white/[0.08] text-sm text-[#F4F3F0] focus:outline-none focus:border-[#E6A960]/60"
                >
                  {GENRES.map((g) => (
                    <option key={g} value={g} className="bg-[#131317]">
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="track-bpm" className="block text-xs font-medium text-[#C8C5BE]">
                  Tempo (BPM)
                </label>
                <input
                  id="track-bpm"
                  type="number"
                  min={VALIDATION.bpmMin}
                  max={VALIDATION.bpmMax}
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#131317] border border-white/[0.08] text-sm font-mono tabular-nums text-[#F4F3F0] focus:outline-none focus:border-[#E6A960]/60"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="track-duration" className="block text-xs font-medium text-[#C8C5BE]">
                  Length (sec)
                </label>
                <input
                  id="track-duration"
                  type="number"
                  min={VALIDATION.durationMin}
                  max={VALIDATION.durationMax}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#131317] border border-white/[0.08] text-sm font-mono tabular-nums text-[#F4F3F0] focus:outline-none focus:border-[#E6A960]/60"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="track-caption" className="block text-xs font-medium text-[#C8C5BE]">
                Story or caption
              </label>
              <textarea
                id="track-caption"
                rows={3}
                maxLength={VALIDATION.captionMax}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Share the session note, lyrics snippet, or gear used..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#131317] border border-white/[0.08] text-sm text-[#F4F3F0] placeholder:text-[#66645F] focus:outline-none focus:border-[#E6A960]/60 resize-none"
              />
            </div>

            {uploadProgress !== null && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-[#9B9892]">
                  <span>Uploading video...</span>
                  <span className="font-mono tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="h-1 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#E6A960] transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {error && (
              <p className="text-xs text-[#E07A7A] leading-relaxed">{error}</p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#E6A960] text-[#0A0A0C] text-sm font-semibold hover:bg-[#F0B974] transition-colors disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {currentUser
                ? submitting
                  ? 'Publishing...'
                  : 'Publish reel'
                : 'Sign in to publish'}
            </button>
          </form>

          {/* Right: Live Vertical Preview */}
          <div className="hidden lg:block lg:col-span-5 sticky top-10">
            <div className="max-w-[300px] mx-auto space-y-3">
              <p className="text-xs text-[#7A7873]">Preview</p>
              <div className="relative aspect-[9/16] rounded-2xl overflow-hidden bg-[#131317] border border-white/10">
                {mode === 'instagram' && previewEmbedUrl ? (
                  <iframe
                    src={previewEmbedUrl}
                    title="Instagram Reel Preview"
                    className="w-full h-full border-0 bg-[#141418]"
                  />
                ) : (
                  <img
                    src={activeStudioCover.posterUrl}
                    alt="Reel preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
                {mode !== 'instagram' && (
                  <>
                    <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                    <div className="absolute left-4 right-4 bottom-5 space-y-1">
                      <p className="text-xs text-[#E6A960] font-medium truncate">
                        @{currentUser?.username || 'your.handle'}
                      </p>
                      <p className="font-display text-base font-semibold text-[#F4F3F0] truncate">
                        {title || 'Track title'}
                      </p>
                      <p className="text-xs text-[#C8C5BE] truncate">
                        {artistName || currentUser?.displayName || 'Artist'} · {genre}
                      </p>
                    </div>
                  </>
                )}
              </div>
              {mode === 'instagram' && validInstagramUrl && (
                <a
                  href={validInstagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-[#9B9892] hover:text-[#F4F3F0]"
                >
                  Verify link
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
