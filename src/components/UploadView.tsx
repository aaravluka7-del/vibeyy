import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Film,
  Instagram,
  Link2,
  Loader2,
  Music,
  RefreshCw,
  Share2,
  Upload,
} from 'lucide-react';
import {
  STUDIO_COVERS,
  extractInstagramUrl,
  formatDuration,
  getInstagramEmbedUrl,
} from '../lib/catalog';
import {
  createReel,
  generateReelId,
  uploadThumbnailToStorage,
  uploadVideoToStorage,
} from '../lib/db';
import { MAX_VIDEO_BYTES, isSupportedVideoFile } from '../lib/shareTarget';
import { formatFileSize, inspectVideoAndCaptureThumbnail } from '../lib/videoUtils';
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
  const initialMode: MediaType = sharedPayload
    ? sharedPayload.kind === 'video'
      ? 'video'
      : sharedPayload.kind === 'link'
        ? 'instagram'
        : 'video'
    : 'studio';

  const [mode, setMode] = useState<MediaType>(initialMode);
  const [title, setTitle] = useState('');
  const [artistName, setArtistName] = useState(currentUser?.displayName || '');
  const [caption, setCaption] = useState('');
  const [genre, setGenre] = useState<Genre>('Lo-Fi');
  const [bpm, setBpm] = useState(92);
  const [durationSec, setDurationSec] = useState(30);

  // Studio preset state
  const [selectedCoverId, setSelectedCoverId] = useState(STUDIO_COVERS[0].id);

  // Video upload & preview state
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [thumbnailBlob, setThumbnailBlob] = useState<Blob | null>(null);
  const [videoDims, setVideoDims] = useState<{ width: number; height: number } | null>(null);
  const [inspectingVideo, setInspectingVideo] = useState(false);

  // Upload progress & status state
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadStage, setUploadStage] = useState('');
  const [publishSuccess, setPublishSuccess] = useState(false);

  // Instagram import state
  const [instagramInput, setInstagramInput] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Refs to prevent duplicate uploads & preserve deterministic reelId across retries
  const publishLockRef = useRef(false);
  const pendingReelIdRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Manage live object URL preview for selected/shared video files
  useEffect(() => {
    if (!videoFile) {
      setVideoPreviewUrl(null);
      setThumbnailBlob(null);
      setVideoDims(null);
      return;
    }

    const url = URL.createObjectURL(videoFile);
    setVideoPreviewUrl(url);

    let cancelled = false;
    setInspectingVideo(true);
    void inspectVideoAndCaptureThumbnail(videoFile).then((meta) => {
      if (cancelled) return;
      setDurationSec(meta.durationSec);
      setThumbnailBlob(meta.thumbnailBlob);
      if (meta.width > 0 && meta.height > 0) {
        setVideoDims({ width: meta.width, height: meta.height });
      }
      setInspectingVideo(false);
    });

    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [videoFile]);

  // Pre-fill when launched from Android native Share menu
  useEffect(() => {
    if (!sharedPayload) return;

    setPublishSuccess(false);
    if (sharedPayload.kind === 'video' && sharedPayload.videoFile) {
      setMode('video');
      setError('');
      setVideoUrlInput('');
      pendingReelIdRef.current = null;
      setVideoFile(sharedPayload.videoFile);
      if (!title) {
        const cleanName = sharedPayload.videoFile.name
          .replace(/\.[^.]+$/, '')
          .replace(/[_-]+/g, ' ')
          .slice(0, VALIDATION.titleMax);
        setTitle(sharedPayload.title.slice(0, VALIDATION.titleMax) || cleanName || 'Shared Video Reel');
      }
      if (sharedPayload.text && !caption) {
        setCaption(sharedPayload.text.slice(0, VALIDATION.captionMax));
      }
    } else if (sharedPayload.kind === 'rejected') {
      setMode('video');
      setVideoFile(null);
      setError(
        sharedPayload.rejectedReason ||
          'The shared item could not be accepted as a video file. Please select a video from your gallery.'
      );
    } else {
      // Honest link-only handling: do not pretend a video file was uploaded
      setMode('instagram');
      setError('');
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
    // Reset input so re-selecting the same file after a clear still triggers onChange
    e.target.value = '';
    if (!file) return;
    if (!isSupportedVideoFile(file)) {
      setError('Please select a valid video file (MP4, WebM, MOV, M4V, or 3GP).');
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setError('Keep video files under 50 MB for smooth reel streaming.');
      return;
    }
    setError('');
    setPublishSuccess(false);
    setVideoUrlInput('');
    pendingReelIdRef.current = null;
    setVideoFile(file);
    if (!title) {
      setTitle(
        file.name
          .replace(/\.[^.]+$/, '')
          .replace(/[_-]+/g, ' ')
          .slice(0, VALIDATION.titleMax)
      );
    }
  };

  const openGalleryPicker = () => {
    setMode('video');
    setError('');
    window.setTimeout(() => {
      fileInputRef.current?.click();
    }, 30);
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (publishLockRef.current || submitting) return;

    if (!currentUser) {
      onRequireAuth('Sign in with Google to publish a song reel to Vibeyy.');
      return;
    }

    setError('');
    setPublishSuccess(false);

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Give your song reel a track title.');
      return;
    }

    const reelId = pendingReelIdRef.current || generateReelId();
    pendingReelIdRef.current = reelId;

    let finalVideoUrl = '';
    let finalInstagramUrl = '';
    let finalPosterUrl = activeStudioCover.posterUrl;
    let finalPreset: AudioPreset = 'none';

    publishLockRef.current = true;
    setSubmitting(true);

    try {
      if (mode === 'video') {
        if (videoFile) {
          setUploadStage('Uploading video to cloud storage...');
          setUploadProgress(5);
          finalVideoUrl = await uploadVideoToStorage(
            videoFile,
            currentUser.uid,
            reelId,
            (pct) => {
              // Reserve 85–100% for thumbnail upload & database save
              setUploadProgress(Math.max(5, Math.min(85, Math.round(pct * 0.85))));
            }
          );

          if (thumbnailBlob) {
            setUploadStage('Saving thumbnail...');
            setUploadProgress(90);
            try {
              finalPosterUrl = await uploadThumbnailToStorage(
                thumbnailBlob,
                currentUser.uid,
                reelId
              );
            } catch {
              // Non-fatal: keep fallback cover poster while using the real uploaded cloud video URL
              finalPosterUrl = activeStudioCover.posterUrl;
            }
          }
        } else {
          const trimmed = videoUrlInput.trim();
          if (!trimmed.startsWith('https://')) {
            throw new Error('Select a video file from your gallery or enter a direct HTTPS video URL.');
          }
          finalVideoUrl = trimmed;
        }
        finalPreset = 'none';
      } else if (mode === 'instagram') {
        const cleanIg = extractInstagramUrl(instagramInput);
        if (!cleanIg) {
          throw new Error('Paste a valid Instagram Reel link (instagram.com/reel/...) or switch to Video Upload.');
        }
        finalInstagramUrl = cleanIg;
        finalPreset = 'none';
      } else {
        finalPosterUrl = activeStudioCover.posterUrl;
        finalPreset = activeStudioCover.preset;
      }

      setUploadStage('Publishing to public feed...');
      setUploadProgress(96);

      const reel = await createReel(currentUser, {
        reelId,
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

      setUploadProgress(100);
      setUploadStage('Published!');
      setPublishSuccess(true);
      pendingReelIdRef.current = null;
      onClearSharedPayload();

      // Brief confirmation state before switching to feed
      window.setTimeout(() => {
        onPublished(reel);
      }, 650);
    } catch (err) {
      setUploadProgress(null);
      setUploadStage('');
      setError(
        err instanceof Error
          ? err.message
          : 'Could not publish your reel. Please check your connection and try again.'
      );
    } finally {
      publishLockRef.current = false;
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
                Upload a video clip, share an Instagram link reference, or craft a studio audio reel.
              </p>
            </header>

            {/* Shared Payload Honest Status Banner */}
            {sharedPayload && sharedPayload.kind === 'video' && (
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#E6A960]/10 border border-[#E6A960]/25 text-xs text-[#E8D5BA]">
                <Check className="w-4 h-4 text-[#E6A960] shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  Video received from your device share menu. Preview it below, confirm the title and genre, then publish to Vibeyy.
                </span>
              </div>
            )}

            {sharedPayload && sharedPayload.kind === 'link' && (
              <div className="p-4 rounded-xl bg-[#2A2218]/90 border border-[#E6A960]/35 space-y-3">
                <div className="flex items-start gap-2.5">
                  <Link2 className="w-4 h-4 text-[#E6A960] shrink-0 mt-0.5" />
                  <div className="space-y-1 text-xs">
                    <p className="font-medium text-[#F4E3C8]">
                      Link detected — no video file was shared
                    </p>
                    <p className="text-[#D8C4A4] leading-relaxed">
                      The app shared a URL instead of a video file. Vibeyy cannot download videos from Instagram links automatically. To publish a native playable video reel, select the video file from your gallery below, or post this link as an Instagram embed reference.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={openGalleryPicker}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E6A960] text-[#0A0A0C] text-xs font-semibold hover:bg-[#F0B974] transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Select video from gallery
                  </button>
                  <button
                    type="button"
                    onClick={onClearSharedPayload}
                    className="px-3 py-1.5 rounded-lg bg-white/5 text-[#C8C5BE] text-xs hover:text-[#F4F3F0] transition-colors"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {sharedPayload && sharedPayload.kind === 'rejected' && (
              <div className="p-4 rounded-xl bg-[#2C191B] border border-[#E07A7A]/35 space-y-2.5">
                <div className="flex items-start gap-2.5 text-xs text-[#F2C3C3]">
                  <AlertCircle className="w-4 h-4 text-[#E07A7A] shrink-0 mt-0.5" />
                  <span className="leading-relaxed">
                    {sharedPayload.rejectedReason ||
                      'Unsupported shared file. Please choose an MP4, WebM, or MOV video under 50 MB.'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={openGalleryPicker}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-[#F4F3F0] text-xs font-medium hover:bg-white/15 transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Choose video from gallery
                </button>
              </div>
            )}

            {/* Mode Segmented Control */}
            <div className="inline-flex p-1 rounded-xl bg-[#141418] border border-white/[0.06]">
              {[
                { id: 'studio' as const, label: 'Studio Audio', icon: Music },
                { id: 'video' as const, label: 'Video Upload', icon: Film },
                { id: 'instagram' as const, label: 'Instagram Link', icon: Instagram },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setMode(tab.id);
                      setError('');
                    }}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-50 ${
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
                <label className="flex flex-col items-center justify-center gap-2 py-7 px-4 rounded-xl border border-dashed border-white/15 bg-[#131317] hover:border-[#E6A960]/50 transition-colors cursor-pointer text-center">
                  <Upload className="w-5 h-5 text-[#E6A960]" />
                  <span className="text-sm font-medium text-[#F4F3F0] break-all max-w-full px-2">
                    {videoFile ? videoFile.name : 'Choose a video from gallery'}
                  </span>
                  <span className="text-xs text-[#7A7873]">
                    {videoFile
                      ? `${formatFileSize(videoFile.size)} · ${inspectingVideo ? 'Reading duration...' : formatDuration(durationSec)}${videoDims ? ` · ${videoDims.width}×${videoDims.height}` : ''}`
                      : 'MP4, WebM, MOV, M4V, or 3GP · up to 50 MB'}
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/*,.mp4,.webm,.mov,.m4v,.3gp"
                    onChange={handleFileChange}
                    disabled={submitting}
                    className="sr-only"
                  />
                </label>

                {/* Mobile inline video preview */}
                {(videoPreviewUrl || videoUrlInput.trim().startsWith('https://')) && (
                  <div className="lg:hidden space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#C8C5BE]">Video preview</span>
                      {videoFile && !submitting && (
                        <button
                          type="button"
                          onClick={() => {
                            setVideoFile(null);
                            pendingReelIdRef.current = null;
                          }}
                          className="text-xs text-[#9B9892] hover:text-[#F4F3F0]"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <div className="relative aspect-[9/16] max-h-[380px] mx-auto rounded-xl overflow-hidden bg-black border border-white/10">
                      <video
                        key={videoPreviewUrl || videoUrlInput.trim()}
                        src={videoPreviewUrl || videoUrlInput.trim()}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-contain bg-black"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="video-url" className="block text-xs font-medium text-[#C8C5BE]">
                    Or paste a direct HTTPS video URL
                  </label>
                  <input
                    id="video-url"
                    type="url"
                    disabled={submitting}
                    value={videoUrlInput}
                    onChange={(e) => {
                      setVideoUrlInput(e.target.value);
                      if (e.target.value) {
                        setVideoFile(null);
                        pendingReelIdRef.current = null;
                      }
                    }}
                    placeholder="https://example.com/clip.mp4"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#131317] border border-white/[0.08] text-sm text-[#F4F3F0] placeholder:text-[#66645F] focus:outline-none focus:border-[#E6A960]/60 disabled:opacity-60"
                  />
                </div>
              </div>
            )}

            {mode === 'instagram' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="ig-url" className="block text-xs font-medium text-[#C8C5BE]">
                    Instagram Reel URL (embed reference)
                  </label>
                  <input
                    id="ig-url"
                    type="url"
                    disabled={submitting}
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
                  <p className="text-[11px] text-[#7A7873] leading-relaxed">
                    Instagram links are embedded directly as external references — Vibeyy never scrapes or downloads video files from Instagram.
                  </p>
                </div>

                {/* Honest Android Native Share Menu guidance */}
                <div className="p-4 rounded-xl bg-[#131317] border border-white/[0.07] space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#F4F3F0]">
                    <Share2 className="w-3.5 h-3.5 text-[#E6A960]" />
                    Share directly to Vibeyy on Android
                  </div>
                  <p className="text-xs text-[#9B9892] leading-relaxed">
                    Install Vibeyy as an app on Android Chrome or Edge. Once installed, you can tap <span className="text-[#D8D5CF]">Share → Vibeyy</span> from your gallery to upload video files directly, or from Instagram to attach a link reference.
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
                  disabled={submitting}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Midnight Echo"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#131317] border border-white/[0.08] text-sm text-[#F4F3F0] placeholder:text-[#66645F] focus:outline-none focus:border-[#E6A960]/60 disabled:opacity-60"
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
                  disabled={submitting}
                  value={artistName}
                  onChange={(e) => setArtistName(e.target.value)}
                  placeholder={currentUser?.displayName || 'Artist name'}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#131317] border border-white/[0.08] text-sm text-[#F4F3F0] placeholder:text-[#66645F] focus:outline-none focus:border-[#E6A960]/60 disabled:opacity-60"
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
                  disabled={submitting}
                  value={genre}
                  onChange={(e) => setGenre(e.target.value as Genre)}
                  className="w-full px-3 py-2.5 rounded-lg bg-[#131317] border border-white/[0.08] text-sm text-[#F4F3F0] focus:outline-none focus:border-[#E6A960]/60 disabled:opacity-60"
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
                  disabled={submitting}
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#131317] border border-white/[0.08] text-sm font-mono tabular-nums text-[#F4F3F0] focus:outline-none focus:border-[#E6A960]/60 disabled:opacity-60"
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
                  disabled={submitting}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#131317] border border-white/[0.08] text-sm font-mono tabular-nums text-[#F4F3F0] focus:outline-none focus:border-[#E6A960]/60 disabled:opacity-60"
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
                disabled={submitting}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Share the session note, lyrics snippet, or gear used..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#131317] border border-white/[0.08] text-sm text-[#F4F3F0] placeholder:text-[#66645F] focus:outline-none focus:border-[#E6A960]/60 resize-none disabled:opacity-60"
              />
            </div>

            {/* Real Upload Progress */}
            {uploadProgress !== null && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-[#9B9892]">
                  <span>{uploadStage || 'Uploading video...'}</span>
                  <span className="font-mono tabular-nums">{uploadProgress}%</span>
                </div>
                <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#E6A960] transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Success Confirmation */}
            {publishSuccess && (
              <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-[#182B21] border border-[#4FA97A]/35 text-xs text-[#B7E7CC]">
                <Check className="w-4 h-4 text-[#58C48A] shrink-0" />
                <span>Reel published publicly. Opening your feed...</span>
              </div>
            )}

            {/* Failure State with Retry Guidance */}
            {error && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#2C191B] border border-[#E07A7A]/35 text-xs text-[#F2C3C3]">
                <AlertCircle className="w-4 h-4 text-[#E07A7A] shrink-0 mt-0.5" />
                <div className="space-y-1.5 min-w-0">
                  <p className="leading-relaxed">{error}</p>
                  {mode === 'video' && videoFile && (
                    <p className="text-[11px] text-[#D8A3A3] flex items-center gap-1">
                      <RefreshCw className="w-3 h-3" />
                      Your selected video is kept ready — tap Publish reel to retry.
                    </p>
                  )}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || publishSuccess}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#E6A960] text-[#0A0A0C] text-sm font-semibold hover:bg-[#F0B974] transition-colors disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {publishSuccess && <Check className="w-4 h-4" />}
              {currentUser
                ? publishSuccess
                  ? 'Published'
                  : submitting
                    ? 'Publishing...'
                    : 'Publish reel'
                : 'Sign in to publish'}
            </button>
          </form>

          {/* Right: Live Vertical Preview (Desktop) */}
          <div className="hidden lg:block lg:col-span-5 sticky top-10">
            <div className="max-w-[300px] mx-auto space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs text-[#7A7873]">Preview</p>
                {mode === 'video' && videoFile && !submitting && (
                  <button
                    type="button"
                    onClick={() => {
                      setVideoFile(null);
                      pendingReelIdRef.current = null;
                    }}
                    className="text-xs text-[#9B9892] hover:text-[#F4F3F0]"
                  >
                    Remove
                  </button>
                )}
              </div>
              <div className="relative aspect-[9/16] rounded-2xl overflow-hidden bg-[#131317] border border-white/10">
                {mode === 'instagram' && previewEmbedUrl ? (
                  <iframe
                    src={previewEmbedUrl}
                    title="Instagram Reel Preview"
                    className="w-full h-full border-0 bg-[#141418]"
                  />
                ) : mode === 'video' && (videoPreviewUrl || videoUrlInput.trim().startsWith('https://')) ? (
                  <video
                    key={videoPreviewUrl || videoUrlInput.trim()}
                    src={videoPreviewUrl || videoUrlInput.trim()}
                    controls
                    playsInline
                    muted
                    preload="metadata"
                    className="w-full h-full object-contain bg-black"
                  />
                ) : (
                  <img
                    src={activeStudioCover.posterUrl}
                    alt="Reel preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
                {mode === 'studio' && (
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
              {mode === 'video' && videoFile && (
                <p className="text-[11px] text-[#7A7873] truncate">
                  {formatFileSize(videoFile.size)} · {formatDuration(durationSec)}
                  {videoDims ? ` · ${videoDims.width}×${videoDims.height}` : ''}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
