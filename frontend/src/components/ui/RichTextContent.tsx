import React from 'react';
import { useNavigate } from 'react-router-dom';

interface RichTextContentProps {
  text: string;
  className?: string;
}

const TOKEN_REGEX = /(https?:\/\/[^\s]+|#[A-Za-z0-9_\u00C0-\u024F\u1E00-\u1EFF]{2,40}|@[A-Za-z0-9_.]{3,30})/g;

export const RichTextContent: React.FC<RichTextContentProps> = ({ text, className = '' }) => {
  const navigate = useNavigate();

  if (!text) return null;

  const parts = text.split(TOKEN_REGEX);

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (!part) return null;

        if (part.startsWith('#') && part.length >= 3) {
          return (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/search?q=${encodeURIComponent(part)}&tab=posts`);
              }}
              className="text-orbi-primary hover:underline font-medium inline cursor-pointer"
            >
              {part}
            </button>
          );
        }

        if (part.startsWith('@') && part.length >= 4) {
          const username = part.slice(1);
          return (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/profile/${encodeURIComponent(username)}`);
              }}
              className="text-orbi-primary hover:underline font-medium inline cursor-pointer"
            >
              {part}
            </button>
          );
        }

        if (part.startsWith('http://') || part.startsWith('https://')) {
          return (
            <a
              key={idx}
              href={part}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="text-orbi-primary hover:underline break-all"
            >
              {part}
            </a>
          );
        }

        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
};
