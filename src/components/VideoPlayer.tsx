
import React, { useEffect, useRef, useState } from 'react';

interface YouTubePlayer {
  destroy: () => void;
  setSize: (width: number, height: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
}

interface YouTubePlayerOptions {
  width?: number;
  height?: number;
  videoId: string;
  playerVars?: {
    autoplay?: number;
    controls?: number;
    rel?: number;
    enablejsapi?: number;
    origin?: string;
    fs?: number;
    playsinline?: number;
    iv_load_policy?: number;
    start?: number;
  };
  events?: {
    onStateChange?: (event: { data: number }) => void;
  };
}

interface YouTubeAPI {
  Player: new (
    element: HTMLElement,
    options: YouTubePlayerOptions
  ) => YouTubePlayer;
  PlayerState: {
    ENDED: number;
  };
}

declare global {
  interface Window {
    YT?: YouTubeAPI;
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface VideoPlayerProps {
  videoUrl: string;
  onEnded?: () => void;
  startAt?: number;
  restart?: boolean;
  onProgress?: (positionSeconds: number, durationSeconds: number) => void;
}

let youtubeApiPromise: Promise<YouTubeAPI> | null = null;

const loadYouTubeAPI = (): Promise<YouTubeAPI> => {
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }

  if (youtubeApiPromise) {
    return youtubeApiPromise;
  }

  youtubeApiPromise = new Promise((resolve, reject) => {
    const previousCallback = window.onYouTubeIframeAPIReady;

    window.onYouTubeIframeAPIReady = () => {
      previousCallback?.();

      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        youtubeApiPromise = null;
        reject(new Error('A API do YouTube não foi carregada.'));
      }
    };

    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );

    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;

      script.onerror = () => {
        youtubeApiPromise = null;
        reject(new Error('Não foi possível carregar a API do YouTube.'));
      };

      document.head.appendChild(script);
    }
  });

  return youtubeApiPromise;
};

const VideoPlayer: React.FC<VideoPlayerProps> = ({
  videoUrl,
  onEnded,
  startAt = 0,
  restart = false,
  onProgress,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const onEndedRef = useRef(onEnded);
  const onProgressRef = useRef(onProgress);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );

  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);

  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    let progressInterval: number | null = null;
    setStatus('loading');

    const initializePlayer = async () => {
      const match = videoUrl.match(
        /(?:youtube\.com\/embed\/|youtu\.be\/)([^?&/]+)/
      );

      const videoId = match?.[1];
      const container = containerRef.current;

      if (
        !videoId ||
        !/^[A-Za-z0-9_-]{11}$/.test(videoId) ||
        !container
      ) {
        setStatus('error');
        return;
      }

      try {
        const YT = await loadYouTubeAPI();

        if (cancelled || !containerRef.current) return;

        const playerElement = document.createElement('div');

        playerElement.style.width = '100%';
        playerElement.style.height = '100%';

        container.replaceChildren(playerElement);

        const width = Math.max(
          1,
          Math.round(container.clientWidth)
        );

        const height = Math.max(
          1,
          Math.round(container.clientHeight)
        );

        const player = new YT.Player(playerElement, {
          width,
          height,
          videoId,
          playerVars: {
            autoplay: 1,
            controls: 1,
            rel: 0,
            enablejsapi: 1,
            origin: window.location.origin,
            fs: 1,
            playsinline: 1,
            iv_load_policy: 3,
            start: restart ? 0 : Math.max(0, Math.floor(startAt)),
          },
          events: {
            onStateChange: (event) => {
              if (event.data === YT.PlayerState.ENDED) {
                onEndedRef.current?.();
              }
            },
          },
        });

        if (cancelled) {
          player.destroy();
          return;
        }

        playerRef.current = player;

        if (!restart && startAt > 0) {
          player.seekTo(Math.floor(startAt), true);
        }

        progressInterval = window.setInterval(() => {
          if (!playerRef.current) return;
          const position = playerRef.current.getCurrentTime();
          const duration = playerRef.current.getDuration();
          if (position >= 0 && duration > 0) {
            onProgressRef.current?.(position, duration);
          }
        }, 10000);

        resizeObserver = new ResizeObserver(() => {
          if (!containerRef.current || !playerRef.current) return;

          const newWidth = Math.max(
            1,
            Math.round(containerRef.current.clientWidth)
          );

          const newHeight = Math.max(
            1,
            Math.round(containerRef.current.clientHeight)
          );

          playerRef.current.setSize(newWidth, newHeight);
        });

        resizeObserver.observe(container);
        setStatus('ready');
      } catch (error) {
        console.error('Erro ao carregar o player do YouTube:', error);

        if (!cancelled && containerRef.current) {
          containerRef.current.replaceChildren();

          const iframe = document.createElement('iframe');

          iframe.src = videoUrl;
          iframe.title = 'Player de vídeo do YouTube';
          iframe.allow =
            'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
          iframe.allowFullscreen = true;
          iframe.style.width = '100%';
          iframe.style.height = '100%';
          iframe.style.border = '0';

          containerRef.current.appendChild(iframe);
          setStatus('ready');
        }
      }
    };

    initializePlayer();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (progressInterval !== null) {
        window.clearInterval(progressInterval);
      }

      if (playerRef.current) {
        playerRef.current.destroy();
        playerRef.current = null;
      }
    };
  }, [videoUrl, startAt, restart]);

  return (
    <div className="relative aspect-video w-full overflow-hidden bg-black">
      <div
        ref={containerRef}
        className="absolute inset-0 h-full w-full"
      />
      {status === 'loading' && (
        <div
          className="absolute inset-0 flex items-center justify-center bg-black text-sm text-gray-300"
          role="status"
        >
          Carregando player...
        </div>
      )}
      {status === 'error' && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
          <div>
            <p className="font-semibold text-white">Vídeo indisponível</p>
            <p className="mt-2 text-sm text-gray-400">
              Este conteúdo não possui um endereço de reprodução válido.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default VideoPlayer;
