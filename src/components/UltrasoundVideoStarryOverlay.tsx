import React, { useEffect, useMemo, useState } from 'react';
import {
  computeNonOverlappingStarryLayout,
  type StarryVideoBounds,
} from '../utils/starrySkyLayout';

/**
 * Clean, crisp Storybook Blue Rocket with Toddler Boy Pilot matching the "Узнать пол ребёнка" button,
 * refined with smooth gradients and gentle glow.
 */
export const CleanBoySpaceshipSvg: React.FC = () => (
  <svg
    viewBox="0 0 96 74"
    className="w-full h-full overflow-visible drop-shadow-[0_0_10px_rgba(124,198,242,0.55)]"
  >
    <defs>
      <clipPath id="videoOverlayRocketBoyClip">
        <circle cx="27" cy="14" r="10.2" />
      </clipPath>
    </defs>

    {/* Sparkling Stars Exhaust Trail */}
    <path
      d="M5 30 L6.5 33.5 L10 35 L6.5 36.5 L5 40 L3.5 36.5 L0 35 L3.5 33.5 Z"
      fill="#FFD54F"
    />
    <path
      d="M84 8 L85.2 11 L88.2 12.2 L85.2 13.4 L84 16.4 L82.8 13.4 L79.8 12.2 L82.8 11 Z"
      fill="#FFD54F"
    />

    {/* Warm Golden-Orange Rocket Flame */}
    <path
      d="M20 45 L4 54 L14 37 L7 39 L20 31 Z"
      fill="#FFA726"
      stroke="#F57C00"
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path d="M19 43 L10 48 L17 37 Z" fill="#FFF176" />

    {/* Sleek Storybook Blue Rocket Body */}
    <g transform="translate(10, 6) scale(1.32) rotate(7)">
      {/* Top & Bottom Royal Blue Fins */}
      <path
        d="M6 21 L-1 32 L17 25 Z"
        fill="#1E88E5"
        stroke="#0D47A1"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M10 5 L2 -4 L20 7 Z"
        fill="#1E88E5"
        stroke="#0D47A1"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Main Fuselage */}
      <path
        d="M2 14 C14 -2 44 -2 58 14 C44 30 14 30 2 14 Z"
        fill="#64B5F6"
        stroke="#1565C0"
        strokeWidth="1.6"
      />
      {/* Upper Fuselage Shine */}
      <path
        d="M9 8.5 C20 2.2 37 2.2 47 8"
        fill="none"
        stroke="#E3F2FD"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Royal Blue Nose Cone + White Collar Stripe */}
      <path
        d="M44 4.8 C50.5 7.2 55.5 10.5 58 14 C55.5 17.5 50.5 20.8 44 23.2 Z"
        fill="#1565C0"
      />
      <line
        x1="43.5"
        y1="4.8"
        x2="43.5"
        y2="23.2"
        stroke="#FFFFFF"
        strokeWidth="1.6"
      />

      {/* Cockpit Porthole Window */}
      <circle
        cx="27"
        cy="14"
        r="11.4"
        fill="#FFD54F"
        stroke="#0D47A1"
        strokeWidth="1.5"
      />
      <circle cx="27" cy="14" r="10.2" fill="#E1F5FE" />

      {/* Toddler Boy Pilot Inside Porthole */}
      <g clipPath="url(#videoOverlayRocketBoyClip)">
        <path
          d="M17.5 25 C19.5 19.2 34.5 19.2 36.5 25 Z"
          fill="#42A5F5"
          stroke="#0D47A1"
          strokeWidth="0.95"
        />
        <path
          d="M22.2 20.4 Q27 22.4 31.8 20.4"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <circle cx="27" cy="22.5" r="1.05" fill="#FFD54F" />
        <circle cx="19.5" cy="14.2" r="1.65" fill="#FFE0C8" />
        <circle cx="34.5" cy="14.2" r="1.65" fill="#FFE0C8" />
        <circle
          cx="27"
          cy="14.0"
          r="7.4"
          fill="#FFF0E5"
          stroke="#E59866"
          strokeWidth="0.95"
        />
        <path
          d="M19.5 13.0 C19.9 6.2 34.1 6.2 34.5 13.0 C32.3 9.8 29.8 10.8 27.2 8.9 C24.6 10.8 21.7 9.8 19.5 13.0 Z"
          fill="#6D4C41"
        />
        <path
          d="M26.0 6.5 C27.4 4.8 29.8 5.5 29.0 7.5"
          fill="none"
          stroke="#6D4C41"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
        <path
          d="M22.4 11.2 Q24.1 10.3 25.6 11.2"
          fill="none"
          stroke="#5D4037"
          strokeWidth="1.0"
          strokeLinecap="round"
        />
        <path
          d="M28.4 11.2 Q29.9 10.3 31.6 11.2"
          fill="none"
          stroke="#5D4037"
          strokeWidth="1.0"
          strokeLinecap="round"
        />
        <ellipse cx="24.1" cy="13.6" rx="1.5" ry="1.7" fill="#3E2723" />
        <ellipse cx="29.9" cy="13.6" rx="1.5" ry="1.7" fill="#3E2723" />
        <circle cx="23.6" cy="13.0" r="0.6" fill="#FFFFFF" />
        <circle cx="29.4" cy="13.0" r="0.6" fill="#FFFFFF" />
        <ellipse cx="22.0" cy="15.8" rx="1.65" ry="0.95" fill="#FF80AB" opacity="0.6" />
        <ellipse cx="32.0" cy="15.8" rx="1.65" ry="0.95" fill="#FF80AB" opacity="0.6" />
        <path
          d="M24.6 16.4 Q27 18.2 29.4 16.4"
          fill="none"
          stroke="#C2185B"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <circle
          cx="20.6"
          cy="18.8"
          r="1.75"
          fill="#FFF0E5"
          stroke="#E59866"
          strokeWidth="0.75"
        />
      </g>

      <circle
        cx="27"
        cy="14"
        r="10.2"
        fill="none"
        stroke="#0D47A1"
        strokeWidth="1.35"
      />
      <path
        d="M19.8 9.4 A8.4 8.4 0 0 1 26.4 6.0"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity="0.85"
      />
    </g>
  </svg>
);

/**
 * Clean, crisp Storybook Little Princess matching the "Узнать пол ребёнка" button,
 * without any cluttered oval disc under her shoes.
 */
export const CleanPrincessSvg: React.FC = () => (
  <svg
    viewBox="-4 -4 76 82"
    className="w-full h-full overflow-visible drop-shadow-[0_0_10px_rgba(244,151,182,0.55)]"
  >
    {/* Toddler Legs & Mary Jane Shoes */}
    <path
      d="M29 54 L27.5 62"
      stroke="#FFE0C8"
      strokeWidth="3.5"
      strokeLinecap="round"
    />
    <path
      d="M35 54 L36.5 62"
      stroke="#FFE0C8"
      strokeWidth="3.5"
      strokeLinecap="round"
    />
    <line
      x1="27.8"
      y1="58.8"
      x2="27.5"
      y2="62"
      stroke="#FFFFFF"
      strokeWidth="3.6"
      strokeLinecap="round"
    />
    <line
      x1="36.2"
      y1="58.8"
      x2="36.5"
      y2="62"
      stroke="#FFFFFF"
      strokeWidth="3.6"
      strokeLinecap="round"
    />
    <ellipse cx="26.4" cy="63.2" rx="3.5" ry="2.1" fill="#D81B60" />
    <ellipse cx="37.6" cy="63.2" rx="3.5" ry="2.1" fill="#D81B60" />

    {/* Toddler Arms & Puffed Sleeves */}
    <path
      d="M24.5 39 C20 41.5 21 46.5 25.5 48"
      fill="none"
      stroke="#FFE0C8"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <path
      d="M39.5 39 C44 41.5 43 46.5 38.5 48"
      fill="none"
      stroke="#FFE0C8"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <circle
      cx="24"
      cy="39"
      r="3.5"
      fill="#FCE4EC"
      stroke="#D81B60"
      strokeWidth="1.2"
    />
    <circle
      cx="40"
      cy="39"
      r="3.5"
      fill="#FCE4EC"
      stroke="#D81B60"
      strokeWidth="1.2"
    />

    {/* Compact A-Line Toddler Princess Dress */}
    <path
      d="M25.5 37 L38.5 37 L44.5 54 C38.5 56.8 25.5 56.8 19.5 54 Z"
      fill="#F48FB1"
      stroke="#C2185B"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M28.2 37 L35.8 37 L38.5 54 C34.8 55.4 29.2 55.4 25.5 54 Z"
      fill="#FCE4EC"
    />
    <path
      d="M26.5 37 Q29.2 40.2 32 37.8 Q34.8 40.2 37.5 37"
      fill="#FFFFFF"
      stroke="#D81B60"
      strokeWidth="1"
    />
    <path
      d="M20.5 53.5 Q24 55.8 27.5 54 Q32 56.2 36.5 54 Q40 55.8 43.5 53.5"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <circle cx="32" cy="43" r="1.6" fill="#D81B60" />
    <path d="M32 43 L28.6 41.3 L29.1 44.7 Z" fill="#EC407A" />
    <path d="M32 43 L35.4 41.3 L34.9 44.7 Z" fill="#EC407A" />

    {/* Toddler Princess Head + Crown */}
    <g>
      <circle cx="20.2" cy="27.5" r="4.2" fill="#6D4C41" />
      <circle cx="43.8" cy="27.5" r="4.2" fill="#6D4C41" />
      <circle cx="20.5" cy="26.5" r="2.1" fill="#FFE0C8" />
      <circle cx="43.5" cy="26.5" r="2.1" fill="#FFE0C8" />

      <ellipse
        cx="32"
        cy="26"
        rx="11.4"
        ry="10.8"
        fill="#FFF0E5"
        stroke="#E59866"
        strokeWidth="1.2"
      />
      <path
        d="M20.8 24 C21.8 15 42.2 15 43.2 24 C39 20.2 34.8 21.8 32 19.5 C29.2 21.8 25 20.2 20.8 24 Z"
        fill="#6D4C41"
      />
      <circle cx="20.5" cy="23.5" r="2.2" fill="#F48FB1" />
      <circle cx="43.5" cy="23.5" r="2.2" fill="#F48FB1" />

      <path
        d="M25.2 22.2 Q27.2 21.2 29 22.2"
        fill="none"
        stroke="#5D4037"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <path
        d="M35 22.2 Q36.8 21.2 38.8 22.2"
        fill="none"
        stroke="#5D4037"
        strokeWidth="1.15"
        strokeLinecap="round"
      />

      <ellipse cx="27.2" cy="25.8" rx="2.2" ry="2.45" fill="#3E2723" />
      <ellipse cx="36.8" cy="25.8" rx="2.2" ry="2.45" fill="#3E2723" />
      <circle cx="26.5" cy="24.9" r="0.9" fill="#FFFFFF" />
      <circle cx="36.1" cy="24.9" r="0.9" fill="#FFFFFF" />
      <circle cx="27.9" cy="26.6" r="0.45" fill="#FFFFFF" />
      <circle cx="37.5" cy="26.6" r="0.45" fill="#FFFFFF" />

      <ellipse
        cx="23.8"
        cy="29"
        rx="2.9"
        ry="1.75"
        fill="#FF80AB"
        opacity="0.68"
      />
      <ellipse
        cx="40.2"
        cy="29"
        rx="2.9"
        ry="1.75"
        fill="#FF80AB"
        opacity="0.68"
      />
      <path
        d="M29.8 30.2 Q32 31.6 34.2 30.2"
        fill="none"
        stroke="#C2185B"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M24.8 16.8 L26.2 9.5 L29.5 13.5 L32 8 L34.5 13.5 L37.8 9.5 L39.2 16.8 Z"
        fill="#FFD54F"
        stroke="#D97706"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="7.6" r="1.45" fill="#EC407A" />
      <circle cx="26.2" cy="9.1" r="1.1" fill="#F48FB1" />
      <circle cx="37.8" cy="9.1" r="1.1" fill="#F48FB1" />
    </g>
  </svg>
);

type VideoBounds = StarryVideoBounds;

interface UltrasoundVideoStarryOverlayProps {
  videoWrapperRef: React.RefObject<HTMLDivElement | null>;
  hideCenterStars?: boolean;
}

export const UltrasoundVideoStarryOverlay: React.FC<UltrasoundVideoStarryOverlayProps> = ({
  videoWrapperRef,
  hideCenterStars = false,
}) => {
  const [bounds, setBounds] = useState<VideoBounds>(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth || 390 : 390;
    const vh = typeof window !== 'undefined' ? window.innerHeight || 844 : 844;
    return {
      left: vw * 0.11,
      right: vw * 0.89,
      top: vh * 0.21,
      bottom: vh * 0.79,
      vw,
      vh,
    };
  });

  useEffect(() => {
    const measureBounds = (): VideoBounds => {
      const vw = window.innerWidth || 390;
      const vh = window.innerHeight || 844;
      if (videoWrapperRef.current) {
        const r = videoWrapperRef.current.getBoundingClientRect();
        if (r.width > 40 && r.height > 40) {
          return {
            left: r.left,
            right: r.right,
            top: r.top,
            bottom: r.bottom,
            vw,
            vh,
          };
        }
      }
      return {
        left: vw * 0.11,
        right: vw * 0.89,
        top: vh * 0.21,
        bottom: vh * 0.79,
        vw,
        vh,
      };
    };

    const update = () => setBounds(measureBounds());
    update();
    const rafId = window.requestAnimationFrame(update);
    const settleTimer1 = window.setTimeout(update, 120);
    const settleTimer2 = window.setTimeout(update, 680);
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    window.visualViewport?.addEventListener('scroll', update);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && videoWrapperRef.current) {
      ro = new ResizeObserver(update);
      ro.observe(videoWrapperRef.current);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer1);
      window.clearTimeout(settleTimer2);
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('scroll', update);
      ro?.disconnect();
    };
  }, [videoWrapperRef]);

  const placedStars = useMemo(
    () => computeNonOverlappingStarryLayout(bounds, hideCenterStars),
    [bounds, hideCenterStars]
  );

  return (
    <div
      data-testid="ultrasound-video-edge-animations"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden starry-sky-bloom-in"
    >
      {/* Shared soft radial halo definitions (GPU-friendly: zero CSS blur filters during HD video playback) */}
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <defs>
          <radialGradient id="starHaloBlue" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#D6F0FF" stopOpacity="0.65" />
            <stop offset="48%" stopColor="#7CC6F2" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#7CC6F2" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="starHaloPink" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFE2EE" stopOpacity="0.65" />
            <stop offset="48%" stopColor="#F497B6" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#F497B6" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="starHaloCream" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFDF2" stopOpacity="0.7" />
            <stop offset="48%" stopColor="#FFF2C2" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#FFF2C2" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="starHaloPearl" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.68" />
            <stop offset="48%" stopColor="#EAF4FF" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#EAF4FF" stopOpacity="0" />
          </radialGradient>
        </defs>
      </svg>

      {/* Non-Overlapping Gently Shimmering 4-Point Pearlescent Stars Across Black (#000000) Sky */}
      {placedStars.map((star) => {
        const haloUrl =
          star.color === '#7CC6F2'
            ? 'url(#starHaloBlue)'
            : star.color === '#F497B6'
              ? 'url(#starHaloPink)'
              : star.color === '#FFF2C2'
                ? 'url(#starHaloCream)'
                : 'url(#starHaloPearl)';

        return (
          <svg
            key={star.id}
            data-star-zone={star.zone}
            viewBox="0 0 24 24"
            className="absolute animate-starry-gentle-shimmer"
            style={{
              width: `${star.sizePx}px`,
              height: `${star.sizePx}px`,
              left: `${(star.left - star.sizePx * 0.5).toFixed(1)}px`,
              top: `${(star.top - star.sizePx * 0.5).toFixed(1)}px`,
              color: star.color,
              animationDelay: `${star.delaySec}s`,
              animationDuration: `${star.durationSec}s`,
              willChange: 'transform, opacity',
              contain: 'layout style',
            }}
          >
            {/* Silky soft pearlescent halo */}
            <circle cx="12" cy="12" r="11" fill={haloUrl} />
            {/* Graceful 4-point pastel star body */}
            <path
              fill="currentColor"
              fillOpacity={star.peakOpacity}
              d="M12 1.2 C12.5 8.2 15.8 11.5 22.8 12 C15.8 12.5 12.5 15.8 12 22.8 C11.5 15.8 8.2 12.5 1.2 12 C8.2 11.5 11.5 8.2 12 1.2 Z"
            />
            {/* Delicate shimmering white-pearl inner gleam */}
            <path
              fill="#FFFFFF"
              fillOpacity="0.72"
              d="M12 5.4 C12.3 9.7 14.3 11.7 18.6 12 C14.3 12.3 12.3 14.3 12 18.6 C11.7 14.3 9.7 12.3 5.4 12 C9.7 11.7 11.7 9.7 12 5.4 Z"
            />
          </svg>
        );
      })}
    </div>
  );
};
