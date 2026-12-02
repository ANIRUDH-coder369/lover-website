export const DEFAULT_YOUTUBE_URL = 'https://youtu.be/UjbrP2WfS6I';
export const DEFAULT_YOUTUBE_ID = 'UjbrP2WfS6I';

export function extractYouTubeId(input) {
  if (!input || typeof input !== 'string') return DEFAULT_YOUTUBE_ID;
  const trimmed = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;

  try {
    const url = new URL(
      trimmed.startsWith('http') ? trimmed : `https://${trimmed}`
    );
    if (url.hostname.includes('youtu.be')) {
      const seg = url.pathname.replace(/^\/+/, '').split('/')[0];
      if (/^[A-Za-z0-9_-]{11}$/.test(seg)) return seg;
    }
    const vParam = url.searchParams.get('v');
    if (vParam && /^[A-Za-z0-9_-]{11}$/.test(vParam)) return vParam;

    const parts = url.pathname.split('/').filter(Boolean);
    const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts');
    if (embedIdx >= 0 && /^[A-Za-z0-9_-]{11}$/.test(parts[embedIdx + 1] || '')) {
      return parts[embedIdx + 1];
    }
  } catch {
    // Fallback regex
  }

  const m = trimmed.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : DEFAULT_YOUTUBE_ID;
}

let apiPromise = null;
function loadYouTubeIframeAPI() {
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (apiPromise) return apiPromise;

  apiPromise = new Promise((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevReady) prevReady();
      resolve(window.YT);
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => reject(new Error('YouTube IFrame API failed to load'));
    document.head.appendChild(script);

    window.setTimeout(() => {
      if (!window.YT || !window.YT.Player) {
        reject(new Error('YouTube IFrame API timeout'));
      }
    }, 10000);
  });

  return apiPromise;
}

export class YouTubeSongPlayer {
  constructor(elementId, initialUrlOrId, callbacks = {}) {
    this.elementId = elementId;
    this.videoId = extractYouTubeId(initialUrlOrId);
    this.callbacks = callbacks;

    this.player = null;
    this.isReady = false;
    this.hasError = false;
    this.pendingPlay = false;
    this.isPlaying = false;
    this._initStarted = false;

    if (!callbacks.lazy) {
      this._init();
    }
  }

  async _init() {
    if (this._initStarted) return;
    this._initStarted = true;
    try {
      const YT = await loadYouTubeIframeAPI();
      this.player = new YT.Player(this.elementId, {
        width: '200',
        height: '113',
        videoId: this.videoId,
        playerVars: {
          autoplay: 0,
          controls: 1,
          disablekb: 1,
          fs: 0,
          loop: 1,
          playlist: this.videoId,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            this.isReady = true;
            this.hasError = false;
            try {
              this.player.setVolume(82);
            } catch {
              // Ignore
            }
            if (this.pendingPlay) {
              this.pendingPlay = false;
              this.play();
            }
            if (this.callbacks.onReady) this.callbacks.onReady();
          },
          onStateChange: (event) => {
            const state = event.data;
            if (state === YT.PlayerState.PLAYING) {
              this.isPlaying = true;
              if (this.callbacks.onPlayingChange) {
                this.callbacks.onPlayingChange(true);
              }
            } else if (state === YT.PlayerState.PAUSED) {
              this.isPlaying = false;
              if (this.callbacks.onPlayingChange) {
                this.callbacks.onPlayingChange(false);
              }
            } else if (state === YT.PlayerState.ENDED) {
              // Ensure seamless loop
              try {
                this.player.seekTo(0);
                this.player.playVideo();
              } catch {
                // Ignore
              }
            }
          },
          onError: () => {
            this.hasError = true;
            this.isPlaying = false;
            if (this.callbacks.onError) this.callbacks.onError();
          },
        },
      });
    } catch {
      this.hasError = true;
      if (this.callbacks.onError) this.callbacks.onError();
    }
  }

  play() {
    if (this.hasError) return false;
    if (!this._initStarted) {
      this.pendingPlay = true;
      this._init();
      return true;
    }
    if (!this.isReady || !this.player) {
      this.pendingPlay = true;
      return true;
    }
    try {
      this.player.unMute();
      this.player.setVolume(82);
      this.player.playVideo();
      this.isPlaying = true;
      return true;
    } catch {
      this.hasError = true;
      if (this.callbacks.onError) this.callbacks.onError();
      return false;
    }
  }

  pause() {
    this.pendingPlay = false;
    this.isPlaying = false;
    if (this.isReady && this.player) {
      try {
        this.player.pauseVideo();
      } catch {
        // Ignore
      }
    }
  }

  setVideo(urlOrId) {
    const nextId = extractYouTubeId(urlOrId);
    if (nextId === this.videoId && !this.hasError) return;
    this.videoId = nextId;
    this.hasError = false;
    if (this.isReady && this.player) {
      try {
        this.player.loadPlaylist({
          playlist: [nextId],
          index: 0,
        });
        this.player.setLoop(true);
        if (this.isPlaying || this.pendingPlay) {
          this.play();
        }
      } catch {
        this.hasError = true;
        if (this.callbacks.onError) this.callbacks.onError();
      }
    }
  }
}
