import { useState } from "react";
import { ExternalLink, Play } from "lucide-react";
import { parseFeaturedVideoUrl } from "@/lib/featured-videos";

export function FeaturedVideoCard({ url }: { url: string }) {
  const [unavailable, setUnavailable] = useState(false);
  const video = parseFeaturedVideoUrl(url);

  if (!video) {
    return (
      <article className="overflow-hidden rounded-xl border bg-white p-4">
        <p className="text-sm text-muted-foreground">This video link is unavailable.</p>
      </article>
    );
  }

  return (
    <article className="overflow-hidden rounded-xl border bg-white">
      <div className="relative aspect-video bg-slate-950">
        {!unavailable ? (
          <iframe
            src={video.embedUrl}
            title={`${video.provider} featured video`}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="absolute inset-0 size-full"
            onError={() => setUnavailable(true)}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-white">
            <Play aria-hidden="true" className="size-7" />
            <span>Preview unavailable</span>
          </div>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 p-3">
        <span className="text-sm font-medium">{video.provider}</span>
        <a
          href={video.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-sm font-medium text-accent-foreground hover:bg-highlight focus-visible:ring-2 focus-visible:ring-ring"
        >
          Open Video
          <ExternalLink aria-hidden="true" className="size-3.5" />
        </a>
      </div>
    </article>
  );
}
