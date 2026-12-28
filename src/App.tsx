import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Loader2,
  Plus,
  Radio,
  User,
  WifiOff,
} from 'lucide-react';
import {
  CURATED_CREATORS,
  CURATED_REELS,
  extractInstagramUrl,
  formatCompactCount,
  formatDuration,
} from './lib/catalog';
import { audioEngine } from './lib/audioEngine';
import {
  addReelComment,
  deleteReel,
  deleteReelComment,
  fetchFeaturedCreators,
  fetchFollowingIds,
  fetchReelComments,
  fetchUserProfile,
  hasUserLikedReel,
  incrementReelShareCount,
  subscribePublicReels,
  toggleFollowCreator,
  toggleReelLike,
} from './lib/db';
import {
  auth,
  getAuthErrorMessage,
  isTransientFirestoreError,
  resolveGoogleRedirect,
  signInWithGoogle,
  testConnection,
} from './lib/firebase';
import { consumeSharedTarget } from './lib/shareTarget';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { AuthSheet } from './components/AuthSheet';
import { CommentsDrawer } from './components/CommentsDrawer';
import { DiscoverView } from './components/DiscoverView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProfileView } from './components/ProfileView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReelSlide } from './components/ReelSlide';
import { UploadView } from './components/UploadView';
import { UsernameModal } from './components/UsernameModal';
import type {
  AppView,
  FeedScope,
  Reel,
  ReelComment,
  SharedPayload,
  UserProfile,
} from './types';

const LOCAL_LIKES_KEY = 'vibeyy_curated_likes_v1';
const LOCAL_FOLLOWS_KEY = 'vibeyy_curated_follows_v1';
const LOCAL_COMMENTS_KEY = 'vibeyy_curated_comments_v1';

function readJsonSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function readLocalComments(): Record<string, ReelComment[]> {
  try {
    const raw = localStorage.getItem(LOCAL_COMMENTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function VibeyyApp() {
  const isOnline = useOnlineStatus();

  // Auth & Profile State
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [needsUsername, setNeedsUsername] = useState(false);
  const [authSheet, setAuthSheet] = useState<{ open: boolean; reason?: string }>({ open: false });

  // Navigation State
  const [view, setView] = useState<AppView>('feed');
  const [feedScope, setFeedScope] = useState<FeedScope>('for-you');
  const [viewingCreatorId, setViewingCreatorId] = useState<string | null>(null);
  const [viewingCreatorProfile, setViewingCreatorProfile] = useState<UserProfile | null>(null);

  // Reels & Directory State
  const [dbReels, setDbReels] = useState<Reel[]>([]);
  const [dbCreators, setDbCreators] = useState<UserProfile[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);

  // Social Interactions
  const [dbLikedIds, setDbLikedIds] = useState<Set<string>>(new Set());
  const [curatedLikedIds, setCuratedLikedIds] = useState<Set<string>>(() =>
    readJsonSet(LOCAL_LIKES_KEY)
  );
  const [dbFollowingIds, setDbFollowingIds] = useState<Set<string>>(new Set());
  const [curatedFollowingIds, setCuratedFollowingIds] = useState<Set<string>>(() =>
    readJsonSet(LOCAL_FOLLOWS_KEY)
  );
  const [localCommentsMap, setLocalCommentsMap] = useState<Record<string, ReelComment[]>>(() =>
    readLocalComments()
  );

  // Comments Drawer / Panel State
  const [commentsOpenMobile, setCommentsOpenMobile] = useState(false);
  const [commentsByReel, setCommentsByReel] = useState<Record<string, ReelComment[]>>({});
  const [commentsLoading, setCommentsLoading] = useState(false);

  // Android Web Share Target Payload
  const [sharedPayload, setSharedPayload] = useState<SharedPayload | null>(null);

  // Subtle Toast
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const feedScrollRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Combined liked & following sets
  const likedIds = useMemo(() => {
    const merged = new Set(dbLikedIds);
    curatedLikedIds.forEach((id) => merged.add(id));
    return merged;
  }, [dbLikedIds, curatedLikedIds]);

  const followingIds = useMemo(() => {
    const merged = new Set(dbFollowingIds);
    curatedFollowingIds.forEach((id) => merged.add(id));
    return merged;
  }, [dbFollowingIds, curatedFollowingIds]);

  // Combined Reels (user Firestore reels first, then curated showcase reels)
  const allReels = useMemo(() => {
    const curatedWithCounts = CURATED_REELS.map((r) => {
      const localLiked = curatedLikedIds.has(r.id) ? 1 : 0;
      const localCommentCount = (localCommentsMap[r.id] || []).length;
      return {
        ...r,
        likesCount: r.likesCount + localLiked,
        commentsCount: r.commentsCount + localCommentCount,
      };
    });
    return [...dbReels, ...curatedWithCounts];
  }, [dbReels, curatedLikedIds, localCommentsMap]);

  const visibleFeedReels = useMemo(() => {
    if (feedScope === 'following') {
      return allReels.filter((r) => followingIds.has(r.authorId));
    }
    return allReels;
  }, [allReels, feedScope, followingIds]);

  const activeReel = visibleFeedReels[activeIndex] || visibleFeedReels[0] || null;

  // Combined Creator Directory
  const allCreators = useMemo(() => {
    const map = new Map<string, UserProfile>();
    dbCreators.forEach((c) => map.set(c.uid, c));
    Object.values(CURATED_CREATORS).forEach((c) => {
      const extra = curatedFollowingIds.has(c.uid) ? 1 : 0;
      map.set(c.uid, { ...c, followersCount: c.followersCount + extra });
    });
    return Array.from(map.values());
  }, [dbCreators, curatedFollowingIds]);

  // Persist local showcase interactions
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_LIKES_KEY, JSON.stringify(Array.from(curatedLikedIds)));
    } catch {
      // Ignore storage quota errors
    }
  }, [curatedLikedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_FOLLOWS_KEY, JSON.stringify(Array.from(curatedFollowingIds)));
    } catch {
      // Ignore storage quota errors
    }
  }, [curatedFollowingIds]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_COMMENTS_KEY, JSON.stringify(localCommentsMap));
    } catch {
      // Ignore storage quota errors
    }
  }, [localCommentsMap]);

  // Startup connection ping + consume Android Web Share Target (POST IndexedDB queue or GET params)
  useEffect(() => {
    void testConnection();
    const params = new URLSearchParams(window.location.search);
    const isShared = params.get('shared') === '1';
    const rawUrl = params.get('url') || '';
    const rawText = params.get('text') || '';
    const rawTitle = params.get('title') || '';

    const handleShareStartup = async () => {
      if (isShared) {
        const queued = await consumeSharedTarget();
        if (queued) {
          setSharedPayload(queued);
          setView('upload');
          window.history.replaceState({}, document.title, window.location.pathname);
          return;
        }
      }
      if (isShared || rawUrl || rawText) {
        const extracted = extractInstagramUrl(rawUrl) || extractInstagramUrl(rawText) || '';
        if (isShared || extracted) {
          setSharedPayload({
            kind: 'link',
            title: rawTitle,
            text: rawText,
            url: rawUrl,
            instagramUrl: extracted,
            videoFile: null,
          });
          setView('upload');
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      }
    };

    void handleShareStartup();
  }, []);

  // Subscribe live to public reels & load featured creators so uploads appear across users immediately
  useEffect(() => {
    let active = true;
    const unsubReels = subscribePublicReels(
      40,
      (reelsRes) => {
        if (!active) return;
        setDbReels(reelsRes);
        setLoadingFeed(false);
      },
      (err) => {
        console.warn('Public reels subscription warning:', err);
        if (active) setLoadingFeed(false);
      }
    );

    void fetchFeaturedCreators(16)
      .then((creatorsRes) => {
        if (active) setDbCreators(creatorsRes);
      })
      .catch((err) => {
        console.warn('Creator directory load warning:', err);
      });

    return () => {
      active = false;
      unsubReels();
    };
  }, []);

  // Resolve any pending Google OAuth redirect & subscribe to persistent Firebase Auth state
  useEffect(() => {
    let active = true;
    void resolveGoogleRedirect().catch((err) => {
      if (!active) return;
      showToast(getAuthErrorMessage(err));
      setAuthSheet({ open: true, reason: getAuthErrorMessage(err) });
    });

    const hydrateUser = async (user: FirebaseUser, attempt = 0) => {
      try {
        const [prof, following] = await Promise.all([
          fetchUserProfile(user.uid),
          fetchFollowingIds(user.uid),
        ]);
        if (!active) return;
        if (prof) {
          setProfile(prof);
          setNeedsUsername(false);
        } else {
          // Confirmed first-time account with no profile document yet
          setProfile(null);
          setNeedsUsername(true);
        }
        setDbFollowingIds(new Set(following));
      } catch (err) {
        if (!active) return;
        if (isTransientFirestoreError(err) && attempt < 2) {
          window.setTimeout(() => {
            if (active) void hydrateUser(user, attempt + 1);
          }, 1500);
          return;
        }
        console.warn('Error hydrating profile:', err);
        showToast('Signed in, but could not load your profile. Check your connection.');
      } finally {
        if (active) setAuthReady(true);
      }
    };

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      if (user) {
        void hydrateUser(user);
      } else {
        setProfile(null);
        setNeedsUsername(false);
        setDbFollowingIds(new Set());
        setDbLikedIds(new Set());
        setAuthReady(true);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [showToast]);

  // Check if current signed-in user liked the active Firestore reel
  useEffect(() => {
    if (!fbUser || !activeReel || activeReel.isCurated) return;
    let cancelled = false;
    void hasUserLikedReel(activeReel.id, fbUser.uid).then((liked) => {
      if (cancelled) return;
      setDbLikedIds((prev) => {
        const next = new Set(prev);
        if (liked) next.add(activeReel.id);
        else next.delete(activeReel.id);
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [fbUser, activeReel?.id, activeReel?.isCurated]);

  // Sync Web Audio Engine for active Studio Reel
  useEffect(() => {
    if (view !== 'feed' || !activeReel || activeReel.mediaType !== 'studio' || !isPlaying) {
      audioEngine.stop();
      return;
    }
    audioEngine.start(activeReel.audioPreset, activeReel.bpm, isMuted);
    return () => {
      audioEngine.stop();
    };
  }, [view, activeReel?.id, activeReel?.mediaType, activeReel?.audioPreset, activeReel?.bpm, isPlaying, isMuted]);

  // Load comments for active reel (desktop panel auto-loads; mobile loads when drawer opens)
  const loadCommentsForReel = useCallback(async (reel: Reel) => {
    if (reel.isCurated) {
      return;
    }
    setCommentsLoading(true);
    try {
      const list = await fetchReelComments(reel.id, 50);
      setCommentsByReel((prev) => ({ ...prev, [reel.id]: list }));
    } catch (err) {
      console.warn('Could not load comments:', err);
    } finally {
      setCommentsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (view !== 'feed' || !activeReel || activeReel.isCurated) return;
    void loadCommentsForReel(activeReel);
  }, [view, activeReel?.id, activeReel?.isCurated, loadCommentsForReel]);

  // Keep activeIndex in bounds when switching scope
  useEffect(() => {
    if (activeIndex >= visibleFeedReels.length) {
      setActiveIndex(0);
    }
  }, [visibleFeedReels.length, activeIndex]);

  // Smooth scroll feed handler
  const handleFeedScroll = useCallback(() => {
    const el = feedScrollRef.current;
    if (!el || el.clientHeight === 0) return;
    const idx = Math.round(el.scrollTop / el.clientHeight);
    if (idx !== activeIndex && idx >= 0 && idx < visibleFeedReels.length) {
      setActiveIndex(idx);
      setIsPlaying(true);
    }
  }, [activeIndex, visibleFeedReels.length]);

  const scrollToReelIndex = useCallback((idx: number) => {
    const el = feedScrollRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(visibleFeedReels.length - 1, idx));
    setActiveIndex(clamped);
    setIsPlaying(true);
    el.scrollTo({
      top: clamped * el.clientHeight,
      behavior: 'smooth',
    });
  }, [visibleFeedReels.length]);

  // Keyboard navigation inside Feed
  useEffect(() => {
    if (view !== 'feed') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault();
        scrollToReelIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault();
        scrollToReelIndex(activeIndex - 1);
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'm' || e.key === 'M') {
        setIsMuted((m) => !m);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, activeIndex, scrollToReelIndex]);

  // Load creator profile when navigating to another user's profile
  useEffect(() => {
    if (view !== 'profile' || !viewingCreatorId) {
      setViewingCreatorProfile(null);
      return;
    }
    if (profile && viewingCreatorId === profile.uid) {
      setViewingCreatorProfile(profile);
      return;
    }
    const curated = CURATED_CREATORS[viewingCreatorId];
    if (curated) {
      const extra = curatedFollowingIds.has(curated.uid) ? 1 : 0;
      setViewingCreatorProfile({ ...curated, followersCount: curated.followersCount + extra });
      return;
    }
    let cancelled = false;
    void fetchUserProfile(viewingCreatorId).then((p) => {
      if (!cancelled) setViewingCreatorProfile(p);
    });
    return () => {
      cancelled = true;
    };
  }, [view, viewingCreatorId, profile, curatedFollowingIds]);

  const handleGoogleSignIn = async (): Promise<boolean> => {
    const cred = await signInWithGoogle();
    return Boolean(cred);
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setViewingCreatorId(null);
    setView('feed');
    showToast('Signed out');
  };

  const requireAuth = (reason?: string) => {
    setAuthSheet({ open: true, reason });
  };

  const handleToggleLike = async (reel: Reel) => {
    if (reel.isCurated) {
      setCuratedLikedIds((prev) => {
        const next = new Set(prev);
        if (next.has(reel.id)) next.delete(reel.id);
        else next.add(reel.id);
        return next;
      });
      return;
    }
    if (!profile) {
      requireAuth('Sign in with Google to like song reels.');
      return;
    }
    const currentlyLiked = dbLikedIds.has(reel.id);
    // Optimistic update
    setDbLikedIds((prev) => {
      const next = new Set(prev);
      if (currentlyLiked) next.delete(reel.id);
      else next.add(reel.id);
      return next;
    });
    setDbReels((prev) =>
      prev.map((r) =>
        r.id === reel.id
          ? { ...r, likesCount: Math.max(0, r.likesCount + (currentlyLiked ? -1 : 1)) }
          : r
      )
    );
    try {
      await toggleReelLike(reel.id, profile.uid, currentlyLiked);
    } catch {
      // Revert on failure
      setDbLikedIds((prev) => {
        const next = new Set(prev);
        if (currentlyLiked) next.add(reel.id);
        else next.delete(reel.id);
        return next;
      });
      showToast('Could not update like. Try again.');
    }
  };

  const handleAddComment = async (reel: Reel, text: string) => {
    if (!profile) {
      requireAuth('Sign in with Google to comment on song reels.');
      return;
    }
    if (reel.isCurated) {
      const localComment: ReelComment = {
        id: `lc_${Date.now()}`,
        reelId: reel.id,
        authorId: profile.uid,
        authorUsername: profile.username,
        authorDisplayName: profile.displayName,
        authorAvatarUrl: profile.avatarUrl,
        text,
        createdAtMs: Date.now(),
      };
      setLocalCommentsMap((prev) => ({
        ...prev,
        [reel.id]: [localComment, ...(prev[reel.id] || [])],
      }));
      return;
    }
    try {
      const created = await addReelComment(reel.id, profile, text);
      setCommentsByReel((prev) => ({
        ...prev,
        [reel.id]: [created, ...(prev[reel.id] || [])],
      }));
      setDbReels((prev) =>
        prev.map((r) => (r.id === reel.id ? { ...r, commentsCount: r.commentsCount + 1 } : r))
      );
    } catch {
      showToast('Could not post comment.');
    }
  };

  const handleDeleteComment = async (reel: Reel, commentId: string) => {
    if (reel.isCurated) {
      setLocalCommentsMap((prev) => ({
        ...prev,
        [reel.id]: (prev[reel.id] || []).filter((c) => c.id !== commentId),
      }));
      return;
    }
    try {
      await deleteReelComment(reel.id, commentId);
      setCommentsByReel((prev) => ({
        ...prev,
        [reel.id]: (prev[reel.id] || []).filter((c) => c.id !== commentId),
      }));
      setDbReels((prev) =>
        prev.map((r) =>
          r.id === reel.id ? { ...r, commentsCount: Math.max(0, r.commentsCount - 1) } : r
        )
      );
    } catch {
      showToast('Could not delete comment.');
    }
  };

  const handleShareReel = async (reel: Reel) => {
    const shareUrl = `${window.location.origin}/?reel=${encodeURIComponent(reel.id)}`;
    const shareText = `${reel.title} by ${reel.artistName} on Vibeyy`;
    try {
      if (navigator.share) {
        await navigator.share({ title: reel.title, text: shareText, url: shareUrl });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Link copied to clipboard');
      } else {
        showToast('Ready to share');
      }
      if (!reel.isCurated) {
        await incrementReelShareCount(reel.id);
        setDbReels((prev) =>
          prev.map((r) => (r.id === reel.id ? { ...r, sharesCount: r.sharesCount + 1 } : r))
        );
      }
    } catch {
      // User dismissed share sheet
    }
  };

  const handleToggleFollow = async (targetId: string, isCuratedCreator: boolean) => {
    if (profile && targetId === profile.uid) return;
    if (isCuratedCreator) {
      const wasFollowing = curatedFollowingIds.has(targetId);
      setCuratedFollowingIds((prev) => {
        const next = new Set(prev);
        if (wasFollowing) next.delete(targetId);
        else next.add(targetId);
        return next;
      });
      showToast(wasFollowing ? 'Unfollowed creator' : 'Following creator');
      return;
    }
    if (!profile) {
      requireAuth('Sign in with Google to follow creators.');
      return;
    }
    const wasFollowing = dbFollowingIds.has(targetId);
    setDbFollowingIds((prev) => {
      const next = new Set(prev);
      if (wasFollowing) next.delete(targetId);
      else next.add(targetId);
      return next;
    });
    try {
      await toggleFollowCreator(profile.uid, targetId, wasFollowing);
      setProfile((p) =>
        p ? { ...p, followingCount: Math.max(0, p.followingCount + (wasFollowing ? -1 : 1)) } : p
      );
      setDbCreators((prev) =>
        prev.map((c) =>
          c.uid === targetId
            ? { ...c, followersCount: Math.max(0, c.followersCount + (wasFollowing ? -1 : 1)) }
            : c
        )
      );
      setViewingCreatorProfile((vp) =>
        vp && vp.uid === targetId
          ? { ...vp, followersCount: Math.max(0, vp.followersCount + (wasFollowing ? -1 : 1)) }
          : vp
      );
    } catch {
      setDbFollowingIds((prev) => {
        const next = new Set(prev);
        if (wasFollowing) next.add(targetId);
        else next.delete(targetId);
        return next;
      });
      showToast('Could not update follow status.');
    }
  };

  const handleSelectReelFromGrid = (reelId: string) => {
    setFeedScope('for-you');
    const idx = allReels.findIndex((r) => r.id === reelId);
    setView('feed');
    setIsPlaying(true);
    if (idx >= 0) {
      setActiveIndex(idx);
      window.setTimeout(() => {
        const el = feedScrollRef.current;
        if (el) el.scrollTo({ top: idx * el.clientHeight, behavior: 'auto' });
      }, 40);
    }
  };

  const handleOpenCreator = (uid: string) => {
    setViewingCreatorId(uid);
    setView('profile');
  };

  const handlePublishedReel = (reel: Reel) => {
    setDbReels((prev) => (prev.some((r) => r.id === reel.id) ? prev : [reel, ...prev]));
    setProfile((p) => (p ? { ...p, reelsCount: p.reelsCount + 1 } : p));
    setFeedScope('for-you');
    setActiveIndex(0);
    setView('feed');
    setIsPlaying(true);
    showToast('Published to Vibeyy');
    window.setTimeout(() => {
      feedScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    }, 40);
  };

  const handleDeleteReel = async (reel: Reel) => {
    if (!profile || reel.authorId !== profile.uid) return;
    try {
      await deleteReel(reel.id, profile.uid, {
        videoUrl: reel.videoUrl,
        posterUrl: reel.posterUrl,
      });
      setDbReels((prev) => prev.filter((r) => r.id !== reel.id));
      setProfile((p) => (p ? { ...p, reelsCount: Math.max(0, p.reelsCount - 1) } : p));
      showToast('Reel deleted');
    } catch {
      showToast('Could not delete reel.');
    }
  };

  const activeComments = activeReel
    ? activeReel.isCurated
      ? localCommentsMap[activeReel.id] || []
      : commentsByReel[activeReel.id] || []
    : [];

  const nextReel =
    visibleFeedReels.length > 1
      ? visibleFeedReels[(activeIndex + 1) % visibleFeedReels.length]
      : null;

  if (!authReady) {
    return (
      <div className="min-h-screen vibeyy-ambient-bg flex flex-col items-center justify-center gap-3">
        <span className="font-display text-2xl font-semibold tracking-tight text-[#F4F3F0]">
          Vibeyy
        </span>
        <Loader2 className="w-4 h-4 text-[#E6A960] animate-spin" />
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full flex overflow-hidden vibeyy-ambient-bg text-[#F4F3F0]">
      {/* Desktop Left Slim Navigation Rail (clean, quiet, zero pill clutter) */}
      <aside className="hidden lg:flex w-[224px] shrink-0 flex-col justify-between border-r border-white/[0.07] bg-[#0C0C0F]/90 px-5 py-7">
        <div className="space-y-8">
          <button
            onClick={() => {
              setView('feed');
              setViewingCreatorId(null);
            }}
            className="flex items-center gap-2.5 text-left group"
          >
            <svg viewBox="0 0 32 32" className="w-6 h-6 shrink-0" aria-hidden="true">
              <rect x="4" y="11" width="3" height="10" rx="1.5" fill="#E6A960" opacity="0.55" />
              <rect x="10" y="6" width="3" height="20" rx="1.5" fill="#E6A960" opacity="0.85" />
              <rect x="16" y="3" width="3" height="26" rx="1.5" fill="#F4F3F0" />
              <rect x="22" y="8" width="3" height="16" rx="1.5" fill="#E6A960" opacity="0.85" />
              <rect x="28" y="13" width="2.5" height="6" rx="1.25" fill="#E6A960" opacity="0.55" />
            </svg>
            <span className="font-display text-xl font-semibold tracking-tight text-[#F4F3F0]">
              Vibeyy
            </span>
          </button>

          <nav className="space-y-1">
            {[
              { id: 'feed' as const, label: 'Reels', icon: Radio },
              { id: 'discover' as const, label: 'Discover', icon: Compass },
              { id: 'upload' as const, label: 'Post reel', icon: Plus },
              { id: 'profile' as const, label: 'Profile', icon: User },
            ].map((item) => {
              const Icon = item.icon;
              const active = view === item.id && (item.id !== 'profile' || !viewingCreatorId || viewingCreatorId === profile?.uid);
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    if (item.id === 'profile') setViewingCreatorId(null);
                    setView(item.id);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#19191F] text-[#F4F3F0] font-medium'
                      : 'text-[#9B9892] hover:text-[#F4F3F0] hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-[#E6A960]' : ''}`}
                    strokeWidth={1.9}
                  />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {view === 'feed' && (
            <div className="pt-4 border-t border-white/[0.07] space-y-2">
              <p className="px-3 text-[11px] text-[#7A7873]">Feed</p>
              <div className="flex flex-col gap-1">
                {(['for-you', 'following'] as const).map((scope) => (
                  <button
                    key={scope}
                    onClick={() => {
                      setFeedScope(scope);
                      setActiveIndex(0);
                      feedScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                    }}
                    className={`px-3 py-1.5 text-left text-xs rounded-md transition-colors ${
                      feedScope === scope
                        ? 'text-[#E6A960] font-medium bg-[#E6A960]/10'
                        : 'text-[#9B9892] hover:text-[#F4F3F0]'
                    }`}
                  >
                    {scope === 'for-you' ? 'For you' : 'Following'}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-3 pt-4 border-t border-white/[0.07]">
          <PWAInstallButton compact />
          {profile ? (
            <button
              onClick={() => {
                setViewingCreatorId(null);
                setView('profile');
              }}
              className="w-full flex items-center gap-2.5 p-2 rounded-lg hover:bg-white/[0.04] transition-colors text-left"
            >
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-white/10 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#1C1C22] flex items-center justify-center text-xs font-medium text-[#E6A960] shrink-0">
                  {profile.displayName[0]?.toUpperCase() || 'V'}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#F4F3F0] truncate">
                  {profile.displayName}
                </p>
                <p className="text-[11px] text-[#8A8781] truncate">@{profile.username}</p>
              </div>
            </button>
          ) : (
            <button
              onClick={() => requireAuth()}
              className="w-full py-2.5 px-4 rounded-lg bg-[#E6A960] text-[#0A0A0C] text-xs font-semibold hover:bg-[#F0B974] transition-colors whitespace-nowrap"
            >
              Sign in with Google
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="relative flex-1 min-w-0 h-[100dvh] flex flex-col">
        {/* Mobile & Tablet Minimal Floating Top Bar (zero oversized bottom bar!) */}
        <header className="lg:hidden fixed top-0 inset-x-0 z-30 h-14 px-4 flex items-center justify-between pt-safe bg-gradient-to-b from-black/75 via-black/35 to-transparent pointer-events-none">
          <button
            onClick={() => {
              setView('feed');
              setViewingCreatorId(null);
            }}
            className="font-display text-lg font-semibold tracking-tight text-[#F4F3F0] pointer-events-auto drop-shadow"
          >
            Vibeyy
          </button>

          {view === 'feed' && (
            <div className="flex items-center gap-4 text-xs pointer-events-auto">
              <button
                onClick={() => {
                  setFeedScope('for-you');
                  setActiveIndex(0);
                }}
                className={`transition-colors whitespace-nowrap pb-0.5 ${
                  feedScope === 'for-you'
                    ? 'text-[#F4F3F0] font-semibold border-b border-[#E6A960]'
                    : 'text-[#C8C5BE]/80 hover:text-[#F4F3F0]'
                }`}
              >
                For you
              </button>
              <button
                onClick={() => {
                  setFeedScope('following');
                  setActiveIndex(0);
                }}
                className={`transition-colors whitespace-nowrap pb-0.5 ${
                  feedScope === 'following'
                    ? 'text-[#F4F3F0] font-semibold border-b border-[#E6A960]'
                    : 'text-[#C8C5BE]/80 hover:text-[#F4F3F0]'
                }`}
              >
                Following
              </button>
            </div>
          )}

          <div className="flex items-center gap-1 pointer-events-auto">
            <button
              onClick={() => setView('discover')}
              aria-label="Discover"
              className={`w-10 h-10 flex items-center justify-center rounded-full transition-colors ${
                view === 'discover' ? 'text-[#E6A960]' : 'text-[#F4F3F0]/90 hover:text-white'
              }`}
            >
              <Compass className="w-[19px] h-[19px]" strokeWidth={1.9} />
            </button>
            <button
              onClick={() => setView('upload')}
              aria-label="Upload reel"
              className={`w-10 h-10 flex items-center justify-center rounded-full transition-colors ${
                view === 'upload' ? 'text-[#E6A960]' : 'text-[#F4F3F0]/90 hover:text-white'
              }`}
            >
              <Plus className="w-5 h-5" strokeWidth={2} />
            </button>
            <button
              onClick={() => {
                setViewingCreatorId(null);
                setView('profile');
              }}
              aria-label="Profile"
              className={`w-10 h-10 flex items-center justify-center rounded-full transition-colors ${
                view === 'profile' ? 'text-[#E6A960]' : 'text-[#F4F3F0]/90 hover:text-white'
              }`}
            >
              {profile?.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-full object-cover border border-white/30"
                />
              ) : (
                <User className="w-[19px] h-[19px]" strokeWidth={1.9} />
              )}
            </button>
          </div>
        </header>

        {/* FEED VIEW */}
        {view === 'feed' && (
          <div className="flex-1 h-full flex items-stretch justify-center overflow-hidden">
            <div className="relative flex-1 h-full flex items-center justify-center lg:py-5 lg:px-6 overflow-hidden">
              {loadingFeed && visibleFeedReels.length === 0 ? (
                <div className="flex flex-col items-center gap-3 text-center">
                  <Loader2 className="w-6 h-6 text-[#E6A960] animate-spin" />
                  <p className="text-xs text-[#9B9892]">Tuning your feed...</p>
                </div>
              ) : visibleFeedReels.length === 0 ? (
                <div className="max-w-xs text-center space-y-4 px-6">
                  <p className="font-display text-xl font-semibold text-[#F4F3F0]">
                    Follow a few artists
                  </p>
                  <p className="text-sm text-[#9B9892] leading-relaxed">
                    Your Following feed fills up as soon as you follow musicians you enjoy.
                  </p>
                  <button
                    onClick={() => setView('discover')}
                    className="px-5 py-2.5 rounded-lg bg-[#E6A960] text-[#0A0A0C] text-xs font-semibold hover:bg-[#F0B974] transition-colors"
                  >
                    Explore Discover
                  </button>
                </div>
              ) : (
                <>
                  {/* Vertical Snap-Scroll Theater */}
                  <div
                    ref={feedScrollRef}
                    onScroll={handleFeedScroll}
                    className="w-full h-full lg:w-auto lg:h-full lg:aspect-[9/16] lg:max-w-[460px] lg:rounded-2xl overflow-y-scroll snap-y snap-mandatory no-scrollbar lg:border lg:border-white/[0.08] bg-[#0B0B0E] shadow-2xl"
                  >
                    {visibleFeedReels.map((reel, idx) => {
                      const isActive = idx === activeIndex;
                      const shouldPreload = Math.abs(idx - activeIndex) <= 1;
                      return (
                        <div
                          key={reel.id}
                          className="w-full h-full snap-start snap-always shrink-0"
                        >
                          <ReelSlide
                            reel={reel}
                            isActive={isActive}
                            shouldPreload={shouldPreload}
                            isMuted={isMuted}
                            isPlaying={isPlaying}
                            isLiked={likedIds.has(reel.id)}
                            isFollowing={followingIds.has(reel.authorId)}
                            isSelf={profile?.uid === reel.authorId}
                            onToggleMute={() => setIsMuted((m) => !m)}
                            onTogglePlay={() => setIsPlaying((p) => !p)}
                            onToggleLike={() => void handleToggleLike(reel)}
                            onOpenComments={() => setCommentsOpenMobile(true)}
                            onShare={() => void handleShareReel(reel)}
                            onOpenCreator={() => handleOpenCreator(reel.authorId)}
                            onToggleFollow={() =>
                              void handleToggleFollow(reel.authorId, Boolean(reel.isCurated))
                            }
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Edge Up/Down Controls */}
                  {visibleFeedReels.length > 1 && (
                    <div className="hidden lg:flex flex-col gap-2 absolute right-5 top-1/2 -translate-y-1/2 z-20">
                      <button
                        onClick={() => scrollToReelIndex(activeIndex - 1)}
                        disabled={activeIndex === 0}
                        aria-label="Previous reel"
                        className="w-10 h-10 rounded-full bg-[#16161B]/90 border border-white/10 flex items-center justify-center text-[#F4F3F0] hover:border-[#E6A960]/50 disabled:opacity-30 transition-colors"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => scrollToReelIndex(activeIndex + 1)}
                        disabled={activeIndex >= visibleFeedReels.length - 1}
                        aria-label="Next reel"
                        className="w-10 h-10 rounded-full bg-[#16161B]/90 border border-white/10 flex items-center justify-center text-[#F4F3F0] hover:border-[#E6A960]/50 disabled:opacity-30 transition-colors"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Desktop Right Editorial Track & Comments Panel */}
            {activeReel && (
              <aside className="hidden xl:flex w-[340px] shrink-0 flex-col border-l border-white/[0.07] bg-[#0C0C0F]/85 min-h-0">
                <div className="p-5 border-b border-white/[0.07] space-y-3 shrink-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <h2 className="font-display text-base font-semibold text-[#F4F3F0] truncate">
                        {activeReel.title}
                      </h2>
                      <p className="text-xs text-[#9B9892] truncate">
                        {activeReel.artistName} · {activeReel.genre}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-[11px] text-[#7A7873] shrink-0 pt-0.5">
                      {activeReel.bpm} BPM
                    </span>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-[#9B9892] font-mono tabular-nums">
                    <span>{formatCompactCount(activeReel.likesCount)} likes</span>
                    <span>{formatCompactCount(activeReel.commentsCount)} comments</span>
                    <span>{formatDuration(activeReel.durationSec)}</span>
                  </div>
                </div>

                <div className="flex-1 min-h-0">
                  <CommentsDrawer
                    embedded
                    reelTitle={activeReel.title}
                    comments={activeComments}
                    loading={commentsLoading}
                    currentUser={profile}
                    reelAuthorId={activeReel.authorId}
                    onAddComment={(txt) => handleAddComment(activeReel, txt)}
                    onDeleteComment={(cid) => handleDeleteComment(activeReel, cid)}
                    onRequireAuth={() => requireAuth('Sign in with Google to leave a comment.')}
                  />
                </div>

                {nextReel && (
                  <button
                    onClick={() => scrollToReelIndex(activeIndex + 1)}
                    className="p-4 border-t border-white/[0.07] flex items-center gap-3 hover:bg-white/[0.03] transition-colors text-left shrink-0"
                  >
                    {nextReel.posterUrl ? (
                      <img
                        src={nextReel.posterUrl}
                        alt={nextReel.title}
                        referrerPolicy="no-referrer"
                        className="w-10 h-14 rounded-md object-cover border border-white/10 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-14 rounded-md bg-[#1B1B22] shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-[#7A7873]">Up next</p>
                      <p className="text-xs font-medium text-[#F4F3F0] truncate">
                        {nextReel.title}
                      </p>
                      <p className="text-[11px] text-[#9B9892] truncate">
                        {nextReel.artistName}
                      </p>
                    </div>
                  </button>
                )}
              </aside>
            )}
          </div>
        )}

        {/* DISCOVER VIEW */}
        {view === 'discover' && (
          <DiscoverView
            reels={allReels}
            creators={allCreators}
            followingIds={followingIds}
            currentUserId={profile?.uid}
            onSelectReel={handleSelectReelFromGrid}
            onSelectCreator={handleOpenCreator}
            onToggleFollow={(creator) =>
              void handleToggleFollow(creator.uid, Boolean(creator.isCurated))
            }
          />
        )}

        {/* UPLOAD / SHARE IMPORT VIEW */}
        {view === 'upload' && (
          <UploadView
            currentUser={profile}
            sharedPayload={sharedPayload}
            onClearSharedPayload={() => setSharedPayload(null)}
            onRequireAuth={(reason) => requireAuth(reason)}
            onPublished={handlePublishedReel}
          />
        )}

        {/* PROFILE VIEW */}
        {view === 'profile' && (
          <ProfileView
            profile={viewingCreatorId ? viewingCreatorProfile : profile}
            currentUser={profile}
            reels={allReels}
            isFollowing={
              viewingCreatorId ? followingIds.has(viewingCreatorId) : false
            }
            onBack={() => {
              setViewingCreatorId(null);
              setView('feed');
            }}
            onSelectReel={handleSelectReelFromGrid}
            onDeleteReel={handleDeleteReel}
            onToggleFollow={(target) =>
              void handleToggleFollow(target.uid, Boolean(target.isCurated))
            }
            onProfileUpdated={(updated) => {
              setProfile(updated);
              setViewingCreatorProfile(updated);
              setDbReels((prev) =>
                prev.map((r) =>
                  r.authorId === updated.uid
                    ? {
                        ...r,
                        authorUsername: updated.username,
                        authorDisplayName: updated.displayName,
                        authorAvatarUrl: updated.avatarUrl,
                      }
                    : r
                )
              );
              showToast('Profile updated');
            }}
            onSignOut={handleSignOut}
            onRequireAuth={() => requireAuth('Sign in with Google to view your profile.')}
          />
        )}
      </main>

      {/* Mobile Comments Bottom Sheet */}
      {commentsOpenMobile && activeReel && (
        <CommentsDrawer
          reelTitle={activeReel.title}
          comments={activeComments}
          loading={commentsLoading}
          currentUser={profile}
          reelAuthorId={activeReel.authorId}
          onClose={() => setCommentsOpenMobile(false)}
          onAddComment={(txt) => handleAddComment(activeReel, txt)}
          onDeleteComment={(cid) => handleDeleteComment(activeReel, cid)}
          onRequireAuth={() => {
            setCommentsOpenMobile(false);
            requireAuth('Sign in with Google to leave a comment.');
          }}
        />
      )}

      {/* Google Sign-In Modal */}
      <AuthSheet
        open={authSheet.open}
        reason={authSheet.reason}
        onClose={() => setAuthSheet({ open: false })}
        onSignIn={handleGoogleSignIn}
      />

      {/* Required Username Selection Onboarding After Registration */}
      {fbUser && needsUsername && (
        <UsernameModal
          uid={fbUser.uid}
          email={fbUser.email || ''}
          suggestedDisplayName={fbUser.displayName || ''}
          avatarUrl={fbUser.photoURL || ''}
          onComplete={(createdProfile) => {
            setProfile(createdProfile);
            setNeedsUsername(false);
            showToast(`Welcome, @${createdProfile.username}`);
          }}
        />
      )}

      {/* Offline Connectivity Banner */}
      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-50 inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#2A2218] border border-[#E6A960]/35 text-xs text-[#F2D5A8]">
          <WifiOff className="w-3.5 h-3.5" />
          Offline — showing cached reels
        </div>
      )}

      {/* Minimal Toast */}
      {toast && (
        <div className="fixed top-16 lg:top-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-[#1A1A21]/95 border border-white/10 text-xs font-medium text-[#F4F3F0] shadow-xl backdrop-blur-md pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <VibeyyApp />
    </ErrorBoundary>
  );
}
