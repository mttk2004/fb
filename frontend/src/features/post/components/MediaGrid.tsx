import React, { useState } from 'react';
import { ImageViewerModal } from '@/components/ui/ImageViewerModal';

interface MediaGridProps {
  mediaUrls: string[];
  priority?: boolean;
}

export const MediaGrid: React.FC<MediaGridProps> = ({ mediaUrls, priority = false }) => {
  const [activeImageIndex, setActiveImageIndex] = useState<number | null>(null);

  if (!mediaUrls || mediaUrls.length === 0) return null;

  const count = mediaUrls.length;
  const imgLoading: 'eager' | 'lazy' = priority ? 'eager' : 'lazy';
  const highPriorityAttr: Record<string, string> = priority ? { fetchpriority: 'high' } : {};

  return (
    <>
      <div className="mt-3 overflow-hidden rounded-lg border border-divider-light/40 dark:border-divider-dark">
        {count === 1 && (
          <div
            onClick={() => setActiveImageIndex(0)}
            className="cursor-pointer max-h-[500px] overflow-hidden bg-black/5 dark:bg-black/20 flex items-center justify-center"
          >
            <img
              src={mediaUrls[0]}
              alt="Post attachment"
              loading={imgLoading}
              decoding="async"
              {...highPriorityAttr}
              referrerPolicy="no-referrer"
              className="w-full object-cover max-h-[500px] hover:opacity-95 transition-opacity"
            />
          </div>
        )}

        {count === 2 && (
          <div className="grid grid-cols-2 gap-1 max-h-[400px]">
            {mediaUrls.slice(0, 2).map((url, idx) => (
              <div
                key={idx}
                onClick={() => setActiveImageIndex(idx)}
                className="cursor-pointer h-72 sm:h-80 overflow-hidden bg-black/5"
              >
                <img
                  src={url}
                  alt={`Attachment ${idx + 1}`}
                  loading={idx === 0 ? imgLoading : 'lazy'}
                  decoding="async"
                  {...(idx === 0 ? highPriorityAttr : {})}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover hover:opacity-95 transition-opacity"
                />
              </div>
            ))}
          </div>
        )}

        {count === 3 && (
          <div className="grid grid-cols-3 gap-1 max-h-[420px]">
            <div
              onClick={() => setActiveImageIndex(0)}
              className="col-span-2 h-72 sm:h-80 cursor-pointer overflow-hidden bg-black/5"
            >
              <img
                src={mediaUrls[0]}
                alt="Attachment 1"
                loading={imgLoading}
                decoding="async"
                {...highPriorityAttr}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover hover:opacity-95 transition-opacity"
              />
            </div>
            <div className="col-span-1 grid grid-rows-2 gap-1 h-72 sm:h-80">
              {mediaUrls.slice(1, 3).map((url, idx) => (
                <div
                  key={idx}
                  onClick={() => setActiveImageIndex(idx + 1)}
                  className="cursor-pointer h-full overflow-hidden bg-black/5"
                >
                  <img
                    src={url}
                    alt={`Attachment ${idx + 2}`}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover hover:opacity-95 transition-opacity"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {count === 4 && (
          <div className="grid grid-cols-2 gap-1 max-h-[440px]">
            {mediaUrls.slice(0, 4).map((url, idx) => (
              <div
                key={idx}
                onClick={() => setActiveImageIndex(idx)}
                className="cursor-pointer h-44 sm:h-52 overflow-hidden bg-black/5"
              >
                <img
                  src={url}
                  alt={`Attachment ${idx + 1}`}
                  loading={idx === 0 ? imgLoading : 'lazy'}
                  decoding="async"
                  {...(idx === 0 ? highPriorityAttr : {})}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover hover:opacity-95 transition-opacity"
                />
              </div>
            ))}
          </div>
        )}

        {count >= 5 && (
          <div className="grid grid-cols-2 gap-1 max-h-[440px]">
            {mediaUrls.slice(0, 3).map((url, idx) => (
              <div
                key={idx}
                onClick={() => setActiveImageIndex(idx)}
                className="cursor-pointer h-44 sm:h-52 overflow-hidden bg-black/5"
              >
                <img
                  src={url}
                  alt={`Attachment ${idx + 1}`}
                  loading={idx === 0 ? imgLoading : 'lazy'}
                  decoding="async"
                  {...(idx === 0 ? highPriorityAttr : {})}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover hover:opacity-95 transition-opacity"
                />
              </div>
            ))}
            <div
              onClick={() => setActiveImageIndex(3)}
              className="relative cursor-pointer h-44 sm:h-52 overflow-hidden bg-black/5"
            >
              <img
                src={mediaUrls[3]}
                alt="Attachment 4"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white text-2xl font-bold">
                +{count - 3}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Lightbox Fullscreen Viewer with Zoom In/Out */}
      <ImageViewerModal
        isOpen={activeImageIndex !== null}
        onClose={() => setActiveImageIndex(null)}
        images={mediaUrls}
        initialIndex={activeImageIndex ?? 0}
        title="Ảnh bài viết"
      />
    </>
  );
};
