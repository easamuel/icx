import React from 'react';

interface IcxLogoProps {
  variant?: 'sand-on-slate' | 'slate-on-sand' | 'dark' | 'light';
  mark?: 'slash' | 'reel';
  className?: string;
  showText?: boolean;
}

/**
 * Official ICXORA Brand Logo
 * Renders the canonical CEO-approved ICXORA transparent wordmark (/logo.png)
 * across all web pages, headers, footers, and portals.
 */
export function IcxLogo({
  variant = 'light',
  className = '',
}: IcxLogoProps) {
  const isDarkBadge = variant === 'dark' || variant === 'slate-on-sand';

  const img = (
    <img
      src="/logo.png"
      alt="ICXORA"
      className={`h-7 sm:h-8 w-auto object-contain select-none ${className}`}
      decoding="async"
    />
  );

  if (isDarkBadge) {
    return (
      <span className="inline-flex items-center justify-center rounded-2xl bg-zinc-950 px-3.5 py-2 shadow-sm ring-1 ring-zinc-900/10">
        {img}
      </span>
    );
  }

  return <span className="inline-flex items-center select-none">{img}</span>;
}
