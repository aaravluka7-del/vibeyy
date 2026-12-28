import React, { useState } from 'react';
import { Loader2, Send, Trash2, X } from 'lucide-react';
import { formatRelativeTime } from '../lib/catalog';
import { VALIDATION, type ReelComment, type UserProfile } from '../types';

interface Props {
  reelTitle: string;
  comments: ReelComment[];
  loading: boolean;
  currentUser: UserProfile | null;
  reelAuthorId: string;
  embedded?: boolean;
  onClose?: () => void;
  onAddComment: (text: string) => Promise<void>;
  onDeleteComment: (commentId: string) => Promise<void>;
  onRequireAuth: () => void;
}

export const CommentsDrawer: React.FC<Props> = ({
  reelTitle,
  comments,
  loading,
  currentUser,
  reelAuthorId,
  embedded = false,
  onClose,
  onAddComment,
  onDeleteComment,
  onRequireAuth,
}) => {
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const clean = text.trim();
    if (!clean) return;
    setSubmitting(true);
    try {
      await onAddComment(clean);
      setText('');
    } finally {
      setSubmitting(false);
    }
  };

  const inner = (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07] shrink-0">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-semibold text-[#F4F3F0] truncate">
            Comments
          </h3>
          <p className="text-[11px] text-[#9B9892] truncate">{reelTitle}</p>
        </div>
        {onClose && !embedded && (
          <button
            onClick={onClose}
            className="p-2 -mr-2 text-[#9B9892] hover:text-[#F4F3F0] transition-colors"
            aria-label="Close comments"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 min-h-0 no-scrollbar">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-5 h-5 text-[#E6A960] animate-spin" />
          </div>
        ) : comments.length === 0 ? (
          <div className="py-12 text-center space-y-1.5">
            <p className="text-sm text-[#C8C5BE]">No comments yet</p>
            <p className="text-xs text-[#7A7873]">Share a note about this track.</p>
          </div>
        ) : (
          comments.map((comment) => {
            const canDelete =
              currentUser &&
              (currentUser.uid === comment.authorId || currentUser.uid === reelAuthorId);
            return (
              <div key={comment.id} className="flex items-start gap-3 group">
                {comment.authorAvatarUrl ? (
                  <img
                    src={comment.authorAvatarUrl}
                    alt={comment.authorDisplayName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover border border-white/10 shrink-0 mt-0.5"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-[#1F1F26] flex items-center justify-center text-[11px] font-medium text-[#E6A960] shrink-0 mt-0.5">
                    {comment.authorDisplayName[0]?.toUpperCase() || 'V'}
                  </div>
                )}
                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs">
                    <span className="font-medium text-[#F4F3F0] truncate">
                      @{comment.authorUsername}
                    </span>
                    <span className="text-white/25" aria-hidden="true">·</span>
                    <span className="text-[#7A7873] shrink-0">
                      {formatRelativeTime(comment.createdAtMs)}
                    </span>
                  </div>
                  <p className="text-[13px] text-[#D0CEC8] leading-relaxed break-words">
                    {comment.text}
                  </p>
                </div>
                {canDelete && (
                  <button
                    onClick={() => void onDeleteComment(comment.id)}
                    className="opacity-60 sm:opacity-0 group-hover:opacity-100 p-1.5 text-[#7A7873] hover:text-[#E07A7A] transition-opacity shrink-0"
                    aria-label="Delete comment"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="px-4 py-3 border-t border-white/[0.07] shrink-0 pb-safe bg-[#101014]"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={text}
            maxLength={VALIDATION.commentMax}
            onChange={(e) => setText(e.target.value)}
            onFocus={() => {
              if (!currentUser) onRequireAuth();
            }}
            placeholder={currentUser ? 'Add a comment...' : 'Sign in to comment...'}
            className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#1A1A20] border border-white/[0.08] text-sm text-[#F4F3F0] placeholder:text-[#7A7873] focus:outline-none focus:border-[#E6A960]/60 transition-colors"
          />
          <button
            type="submit"
            disabled={submitting || !text.trim()}
            className="w-10 h-10 rounded-lg bg-[#E6A960] text-[#0A0A0C] flex items-center justify-center hover:bg-[#F0B974] transition-colors disabled:opacity-40 shrink-0"
            aria-label="Post comment"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </div>
      </form>
    </div>
  );

  if (embedded) {
    return <div className="h-full flex flex-col min-h-0">{inner}</div>;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg h-[68dvh] rounded-t-3xl bg-[#101014] border-t border-white/10 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mt-2.5 mb-1 shrink-0" />
        {inner}
      </div>
    </div>
  );
};
