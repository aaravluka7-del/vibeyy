import React from 'react';
import { RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let displayMsg = 'Something interrupted playback. Reload to pick up where you left off.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed.error && parsed.error.toLowerCase().includes('quota')) {
        displayMsg = 'Daily database limit reached. Cached reels remain available until tomorrow.';
      } else if (parsed.error && parsed.error.toLowerCase().includes('permission')) {
        displayMsg = 'Please sign in with a verified Google account to perform this action.';
      }
    } catch {
      if (error.message && error.message.length < 160) {
        displayMsg = error.message;
      }
    }
    return { hasError: true, message: displayMsg };
  }

  public componentDidCatch(error: Error): void {
    console.error('Vibeyy boundary caught error:', error);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen vibeyy-ambient-bg flex items-center justify-center p-6 text-center">
          <div className="max-w-sm space-y-5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F4F3F0]">
              Vibeyy hit a pause
            </h1>
            <p className="text-sm text-[#9B9892] leading-relaxed">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#E6A960] text-[#0A0A0C] text-sm font-medium hover:bg-[#F0B974] transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              Reload Vibeyy
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
