import React, { useState } from 'react';
import { Check, Copy, Download, Monitor, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface Props {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<Props> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) return null;

  const isInIframe =
    typeof window !== 'undefined' &&
    (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  const handleClick = () => {
    if (isInstallable) {
      void install();
      return;
    }
    setShowGuide(true);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#E6A960] hover:text-[#F0B974] transition-colors whitespace-nowrap shrink-0'
            : 'inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-white/10 bg-[#1B1B20] text-[#F4F3F0] text-xs font-medium hover:border-[#E6A960]/40 hover:bg-[#222228] transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Download className="w-3.5 h-3.5" />
        Install App
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#141418] border border-white/10 p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Monitor className="w-4 h-4 text-[#E6A960] shrink-0" />
                <h3 className="font-display text-lg font-semibold text-[#F4F3F0]">
                  {isIOS ? 'Install Vibeyy on iOS' : 'Install Vibeyy on Laptop'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 -mr-1.5 -mt-1 text-[#9B9892] hover:text-[#F4F3F0] rounded-lg"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 text-sm text-[#C8C5BE] leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-[#E6A960] pt-0.5">01</span>
                  <span>
                    Tap the <Share className="inline w-3.5 h-3.5 mx-0.5 text-[#F4F3F0]" /> Share button in Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs text-[#E6A960] pt-0.5">02</span>
                  <span>Scroll down and select Add to Home Screen.</span>
                </li>
              </ol>
            ) : (
              <div className="space-y-4">
                {isInIframe && (
                  <p className="text-xs text-[#E8D5BA] bg-[#E6A960]/10 border border-[#E6A960]/25 rounded-lg p-3 leading-relaxed">
                    You are viewing Vibeyy inside a preview window. Browsers only show the Install option when the app is opened directly in its own Chrome or Edge tab.
                  </p>
                )}

                <ol className="space-y-3 text-xs text-[#C8C5BE] leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-[#E6A960] pt-0.5">01</span>
                    <span>Open Vibeyy directly in a full Chrome or Edge browser tab.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-[#E6A960] pt-0.5">02</span>
                    <span>
                      Click the install icon in the right side of the address bar, or open menu (⋮) → <span className="text-[#F4F3F0]">Cast, save, and share</span> → <span className="text-[#F4F3F0]">Install Vibeyy</span>.
                    </span>
                  </li>
                </ol>

                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#1E1E24] border border-white/10 text-xs font-medium text-[#F4F3F0] hover:border-[#E6A960]/40 transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#8AB88E]" />
                      Link copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#E6A960]" />
                      Copy app link
                    </>
                  )}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-lg bg-[#E6A960] text-[#0A0A0C] text-sm font-medium hover:bg-[#F0B974] transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
