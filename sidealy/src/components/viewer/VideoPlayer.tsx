import {
  Maximize,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import type React from "react";
import { useEffect, useRef, useState } from "react";
import type { Artifact } from "../../types";

interface VideoPlayerProps {
  artifact: Artifact;
  onDownload?: () => void;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({ artifact }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const videoUrl =
    artifact.url ||
    (/^data:video\//i.test(artifact.content) ? artifact.content : "");

  useEffect(() => {
    setLoadFailed(false);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, [videoUrl]);

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
    } else {
      void videoRef.current.play().catch(() => setLoadFailed(true));
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!videoRef.current) return;
    const time = Number.parseFloat(e.target.value);
    videoRef.current.currentTime = time;
    setCurrentTime(time);
  };

  const handleFullscreen = () => {
    if (!videoRef.current) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void videoRef.current.requestFullscreen();
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#090a0f]">
      {/* Video Container */}
      <div className="flex-1 flex items-center justify-center p-4 relative group">
        {videoUrl && !loadFailed ? <video
          className="max-h-[75vh] max-w-full rounded-2xl border border-white/10 shadow-2xl bg-black"
          onEnded={() => setIsPlaying(false)}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          onError={() => setLoadFailed(true)}
          onPause={() => setIsPlaying(false)}
          onPlay={() => setIsPlaying(true)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          ref={videoRef}
          src={videoUrl}
        /> : <div className="max-w-md rounded-xl border border-white/10 bg-white/5 p-8 text-center text-sm text-white/60" role="status">
          {loadFailed ? "The video could not be loaded or played." : "No video source is available for this item."}
        </div>}
      </div>

      {/* Video Custom Control Dock */}
      <div className="h-16 shrink-0 border-t border-white/10 bg-[#12141d] px-6 flex flex-col justify-center gap-1.5">
        {/* Progress scrub bar */}
        <input
          aria-label="Video progress"
          className="w-full accent-[var(--idealy-teal-petrol)] cursor-pointer h-1.5 bg-white/10 rounded-lg"
          max={duration || 100}
          min={0}
          onChange={handleSeek}
          step="0.1"
          type="range"
          value={currentTime}
          disabled={!videoUrl || loadFailed || duration <= 0}
        />

        <div className="flex items-center justify-between text-xs text-[#9da5b4]">
          <div className="flex items-center gap-3">
            <button
              aria-label={isPlaying ? "Pause" : "Play"}
              className="grid h-8 w-8 place-items-center rounded-lg bg-white/10 text-white hover:bg-white/20 transition-colors"
              disabled={!videoUrl || loadFailed}
              onClick={togglePlay}
              type="button"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              aria-label={isMuted ? "Rétablir le son" : "Couper le son"}
              className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white/10 hover:text-white transition-colors"
              disabled={!videoUrl || loadFailed}
              onClick={toggleMute}
              type="button"
            >
              {isMuted ? (
                <VolumeX className="h-4 w-4 text-red-400" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>

            <span className="font-mono text-[11px] text-white/80">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              aria-label="Plein écran"
              className="grid h-8 w-8 place-items-center rounded-lg hover:bg-white/10 hover:text-white transition-colors"
              onClick={handleFullscreen}
              type="button"
            >
              <Maximize className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
