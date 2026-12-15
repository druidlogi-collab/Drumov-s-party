import React from 'react';
import { tokenizePastelEmojiText, type PastelEmojiKey } from '../utils/pastelEmoji';

interface PastelEmojiArtworkProps {
  emojiKey: PastelEmojiKey;
  raw?: string;
  className?: string;
}

/**
 * Hand-crafted bright, cheerful pastel nursery SVG emoji icons tuned to the crisp daylight
 * warmth and luminous pink/sky-blue palette of the application.
 */
export const PastelEmojiArtwork: React.FC<PastelEmojiArtworkProps> = ({
  emojiKey,
  className = 'inline-block w-[1.28em] h-[1.28em] align-[-0.24em] shrink-0',
}) => {
  switch (emojiKey) {
    case 'pink_heart':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <path
            d="M12 20.8C12 20.8 3.2 15.2 3.2 9.1C3.2 6.0 5.7 3.9 8.4 3.9C10.1 3.9 11.4 4.9 12 6.3C12.6 4.9 13.9 3.9 15.6 3.9C18.3 3.9 20.8 6.0 20.8 9.1C20.8 15.2 12 20.8 12 20.8Z"
            fill="#FFBDD8"
            stroke="#C92E69"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M12 19.0C12 19.0 4.9 14.3 4.9 9.3C4.9 7.1 6.6 5.6 8.5 5.6C10.1 5.6 11.3 6.7 12 7.9C12.7 6.7 13.9 5.6 15.5 5.6C17.4 5.6 19.1 7.1 19.1 9.3C19.1 14.3 12 19.0 12 19.0Z"
            fill="#FF4F93"
          />
          <ellipse cx="8.5" cy="8.2" rx="1.9" ry="1.15" transform="rotate(-24 8.5 8.2)" fill="#FFFFFF" opacity="0.96" />
          <path d="M19.5 3.4L20.1 4.7L21.4 5.3L20.1 5.9L19.5 7.2L18.9 5.9L17.6 5.3L18.9 4.7Z" fill="#FFD426" stroke="#C77D00" strokeWidth="0.6" strokeLinejoin="round" />
        </svg>
      );

    case 'blue_heart':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <path
            d="M12 20.8C12 20.8 3.2 15.2 3.2 9.1C3.2 6.0 5.7 3.9 8.4 3.9C10.1 3.9 11.4 4.9 12 6.3C12.6 4.9 13.9 3.9 15.6 3.9C18.3 3.9 20.8 6.0 20.8 9.1C20.8 15.2 12 20.8 12 20.8Z"
            fill="#BDE6FF"
            stroke="#156EB8"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M12 19.0C12 19.0 4.9 14.3 4.9 9.3C4.9 7.1 6.6 5.6 8.5 5.6C10.1 5.6 11.3 6.7 12 7.9C12.7 6.7 13.9 5.6 15.5 5.6C17.4 5.6 19.1 7.1 19.1 9.3C19.1 14.3 12 19.0 12 19.0Z"
            fill="#29A3F7"
          />
          <ellipse cx="8.5" cy="8.2" rx="1.9" ry="1.15" transform="rotate(-24 8.5 8.2)" fill="#FFFFFF" opacity="0.96" />
          <path d="M19.5 3.4L20.1 4.7L21.4 5.3L20.1 5.9L19.5 7.2L18.9 5.9L17.6 5.3L18.9 4.7Z" fill="#FFD426" stroke="#C77D00" strokeWidth="0.6" strokeLinejoin="round" />
        </svg>
      );

    case 'face_smile':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="9.3" fill="#FFDC4A" stroke="#C97E08" strokeWidth="1.65" />
          <ellipse cx="7.2" cy="13.2" rx="1.9" ry="1.15" fill="#FF6B9E" opacity="0.88" />
          <ellipse cx="16.8" cy="13.2" rx="1.9" ry="1.15" fill="#FF6B9E" opacity="0.88" />
          <path d="M7.4 10.2Q9 8.4 10.6 10.2" fill="none" stroke="#362118" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M13.4 10.2Q15 8.4 16.6 10.2" fill="none" stroke="#362118" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M8.4 14.3Q12 17.8 15.6 14.3" fill="none" stroke="#362118" strokeWidth="1.8" strokeLinecap="round" />
          <ellipse cx="9.0" cy="6.2" rx="2.5" ry="1.05" fill="#FFFFFF" opacity="0.82" />
        </svg>
      );

    case 'face_joy':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="9.0" fill="#FFDC4A" stroke="#C97E08" strokeWidth="1.65" />
          <path d="M7.0 10.4L10.1 9.2L7.7 11.5" fill="none" stroke="#362118" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M17.0 10.4L13.9 9.2L16.3 11.5" fill="none" stroke="#362118" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M8.1 13.7H15.9C15.6 16.7 14.1 18.2 12 18.2C9.9 18.2 8.4 16.7 8.1 13.7Z" fill="#FF669B" stroke="#362118" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M9.0 14.0H15.0" stroke="#FFFFFF" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M5.5 12.1C4.0 12.3 3.1 13.8 4.0 14.9C4.8 15.8 6.4 14.7 6.5 13.3Z" fill="#32AEFF" stroke="#156EB8" strokeWidth="1.2" />
          <path d="M18.5 12.1C20.0 12.3 20.9 13.8 20.0 14.9C19.2 15.8 17.6 14.7 17.5 13.3Z" fill="#32AEFF" stroke="#156EB8" strokeWidth="1.2" />
        </svg>
      );

    case 'face_heart_eyes':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="9.3" fill="#FFDC4A" stroke="#C97E08" strokeWidth="1.65" />
          <path d="M8.8 11.9C8.8 11.9 6.2 10.2 6.2 8.5C6.2 7.5 7.1 7.0 7.9 7.4C8.4 7.7 8.7 8.1 8.8 8.5C8.9 8.1 9.2 7.7 9.7 7.4C10.5 7.0 11.4 7.5 11.4 8.5C11.4 10.2 8.8 11.9 8.8 11.9Z" fill="#FF3E83" stroke="#B51E57" strokeWidth="0.6" strokeLinejoin="round" />
          <path d="M15.2 11.9C15.2 11.9 12.6 10.2 12.6 8.5C12.6 7.5 13.5 7.0 14.3 7.4C14.8 7.7 15.1 8.1 15.2 8.5C15.3 8.1 15.6 7.7 16.1 7.4C16.9 7.0 17.8 7.5 17.8 8.5C17.8 10.2 15.2 11.9 15.2 11.9Z" fill="#FF3E83" stroke="#B51E57" strokeWidth="0.6" strokeLinejoin="round" />
          <path d="M8.3 14.4Q12 18.0 15.7 14.4" fill="#FF669B" stroke="#362118" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'face_smiling_hearts':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="9.0" fill="#FFDC4A" stroke="#C97E08" strokeWidth="1.65" />
          <ellipse cx="7.3" cy="13.1" rx="1.9" ry="1.15" fill="#FF6B9E" opacity="0.9" />
          <ellipse cx="16.7" cy="13.1" rx="1.9" ry="1.15" fill="#FF6B9E" opacity="0.9" />
          <path d="M7.4 10.6Q9 8.9 10.6 10.6" fill="none" stroke="#362118" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M13.4 10.6Q15 8.9 16.6 10.6" fill="none" stroke="#362118" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M8.8 14.6Q12 17.5 15.2 14.6" fill="none" stroke="#362118" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M18.8 7.7C18.8 7.7 16.9 6.5 16.9 5.3C16.9 4.5 17.6 4.1 18.1 4.4C18.5 4.6 18.7 4.9 18.8 5.2C18.9 4.9 19.1 4.6 19.5 4.4C20.0 4.1 20.7 4.5 20.7 5.3C20.7 6.5 18.8 7.7 18.8 7.7Z" fill="#FF4D8E" stroke="#BA235B" strokeWidth="0.6" />
          <path d="M5.4 19.4C5.4 19.4 3.7 18.3 3.7 17.2C3.7 16.5 4.3 16.1 4.8 16.4C5.1 16.6 5.3 16.8 5.4 17.1C5.5 16.8 5.7 16.6 6.0 16.4C6.5 16.1 7.1 16.5 7.1 17.2C7.1 18.3 5.4 19.4 5.4 19.4Z" fill="#FF4D8E" stroke="#BA235B" strokeWidth="0.6" />
        </svg>
      );

    case 'face_angel':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <circle cx="12" cy="13.4" r="8.2" fill="#FFDF52" stroke="#C97E08" strokeWidth="1.6" />
          <ellipse cx="12" cy="4.4" rx="6.8" ry="2.0" fill="none" stroke="#1E8FE5" strokeWidth="2.0" />
          <ellipse cx="12" cy="4.4" rx="6.8" ry="2.0" fill="none" stroke="#7AD0FF" strokeWidth="0.9" />
          <ellipse cx="7.9" cy="14.3" rx="1.65" ry="1.0" fill="#FF6B9E" opacity="0.88" />
          <ellipse cx="16.1" cy="14.3" rx="1.65" ry="1.0" fill="#FF6B9E" opacity="0.88" />
          <path d="M7.9 11.8Q9.3 10.3 10.7 11.8" fill="none" stroke="#362118" strokeWidth="1.65" strokeLinecap="round" />
          <path d="M13.3 11.8Q14.7 10.3 16.1 11.8" fill="none" stroke="#362118" strokeWidth="1.65" strokeLinecap="round" />
          <path d="M8.8 15.6Q12 18.3 15.2 15.6" fill="none" stroke="#362118" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );

    case 'face_yum':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="9.3" fill="#FFDC4A" stroke="#C97E08" strokeWidth="1.65" />
          <path d="M7.4 10.3Q9 8.5 10.6 10.3" fill="none" stroke="#362118" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M13.4 10.3Q15 8.5 16.6 10.3" fill="none" stroke="#362118" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M8.1 14.3Q12 17.8 15.9 14.3" fill="none" stroke="#362118" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M13.1 15.3C14.2 17.8 16.9 17.5 16.8 14.8" fill="#FF5292" stroke="#B8245B" strokeWidth="1.35" strokeLinecap="round" />
        </svg>
      );

    case 'face_cool':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="9.3" fill="#FFDC4A" stroke="#C97E08" strokeWidth="1.65" />
          <path d="M4.2 9.4H19.8" stroke="#1E3F6B" strokeWidth="1.65" strokeLinecap="round" />
          <rect x="5.0" y="9.1" width="6.1" height="4.4" rx="1.6" fill="#2196F3" stroke="#174578" strokeWidth="1.35" />
          <rect x="12.9" y="9.1" width="6.1" height="4.4" rx="1.6" fill="#2196F3" stroke="#174578" strokeWidth="1.35" />
          <line x1="6.3" y1="10.4" x2="8.2" y2="12.2" stroke="#FFFFFF" strokeWidth="1.35" strokeLinecap="round" />
          <line x1="14.2" y1="10.4" x2="16.1" y2="12.2" stroke="#FFFFFF" strokeWidth="1.35" strokeLinecap="round" />
          <path d="M8.8 15.7Q12.4 17.8 15.6 14.8" fill="none" stroke="#362118" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );

    case 'monkey_see_no':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <circle cx="5.0" cy="10.8" r="2.7" fill="#F2B485" stroke="#8F4C24" strokeWidth="1.45" />
          <circle cx="19.0" cy="10.8" r="2.7" fill="#F2B485" stroke="#8F4C24" strokeWidth="1.45" />
          <circle cx="12" cy="11.6" r="7.5" fill="#D48450" stroke="#80411B" strokeWidth="1.5" />
          <ellipse cx="12" cy="14.5" rx="5.7" ry="4.2" fill="#FFF3E0" />
          <path d="M9.6 15.6Q12 17.3 14.4 15.6" fill="none" stroke="#4D2813" strokeWidth="1.6" strokeLinecap="round" />
          <ellipse cx="8.6" cy="10.1" rx="3.2" ry="3.7" transform="rotate(-14 8.6 10.1)" fill="#E69E6C" stroke="#80411B" strokeWidth="1.4" />
          <ellipse cx="15.4" cy="10.1" rx="3.2" ry="3.7" transform="rotate(14 15.4 10.1)" fill="#E69E6C" stroke="#80411B" strokeWidth="1.4" />
        </svg>
      );

    case 'sparkles':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <path
            d="M11 2.8L12.9 8.1L18.2 10L12.9 11.9L11 17.2L9.1 11.9L3.8 10L9.1 8.1Z"
            fill="#FFD426"
            stroke="#C47800"
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          <path
            d="M17.8 13.3L18.9 15.9L21.5 17L18.9 18.1L17.8 20.7L16.7 18.1L14.1 17L16.7 15.9Z"
            fill="#FF629F"
            stroke="#C72863"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <path
            d="M6.4 15.3L7.2 17.1L9.0 17.9L7.2 18.7L6.4 20.5L5.6 18.7L3.8 17.9L5.6 17.1Z"
            fill="#3EB6FF"
            stroke="#156EB8"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'gift':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <rect x="4.3" y="10" width="15.4" height="10.2" rx="2" fill="#FFD1E5" stroke="#C92E69" strokeWidth="1.55" />
          <rect x="3.3" y="7.0" width="17.4" height="3.8" rx="1.4" fill="#6EC6FF" stroke="#156EB8" strokeWidth="1.5" />
          <rect x="10.2" y="7.0" width="3.6" height="13.2" fill="#FF4B90" stroke="#C92E69" strokeWidth="0.8" />
          <path d="M12 7.0C10.3 3.9 6.8 3.9 7.3 6.1C7.6 7.0 10.1 7.0 12 7.0Z" fill="#FF8AB8" stroke="#C92E69" strokeWidth="1.35" />
          <path d="M12 7.0C13.7 3.9 17.2 3.9 16.7 6.1C16.4 7.0 13.9 7.0 12 7.0Z" fill="#FF8AB8" stroke="#C92E69" strokeWidth="1.35" />
        </svg>
      );

    case 'candy':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <path d="M7.3 16.7L3.1 18.3L5.7 20.9L7.3 16.7Z" fill="#61BFFF" stroke="#156EB8" strokeWidth="1.35" strokeLinejoin="round" />
          <path d="M16.7 7.3L20.9 5.7L18.3 3.1L16.7 7.3Z" fill="#61BFFF" stroke="#156EB8" strokeWidth="1.35" strokeLinejoin="round" />
          <ellipse cx="12" cy="12" rx="6.4" ry="4.5" transform="rotate(-45 12 12)" fill="#FF69A4" stroke="#C42561" strokeWidth="1.55" />
          <path d="M9.5 10.5Q12 12 13.5 14.5" fill="none" stroke="#FFFFFF" strokeWidth="1.75" strokeLinecap="round" />
          <path d="M11.6 8.5Q13.9 10 15.3 12.3" fill="none" stroke="#FFE047" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );

    case 'tornado':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <ellipse cx="12" cy="5.7" rx="7.8" ry="2.3" fill="#82D0FF" stroke="#156EB8" strokeWidth="1.55" />
          <path d="M6.1 9.5C8.5 10.7 15.5 10.7 17.9 9.5" fill="none" stroke="#1E8FE5" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M7.8 12.9C9.8 14.0 14.8 14.0 16.4 12.9" fill="none" stroke="#6252D6" strokeWidth="2.0" strokeLinecap="round" />
          <path d="M9.4 16.1C10.8 17.0 13.8 17.0 15.0 16.1" fill="none" stroke="#1E8FE5" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M11.1 19.4Q12.8 20.0 13.8 18.8" fill="none" stroke="#FF4F93" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'zzz':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <path d="M12.4 4.3H19.2L12.4 11.2H19.2" fill="none" stroke="#1E84D6" strokeWidth="2.35" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M6.2 10.4H11.5L6.2 15.7H11.5" fill="none" stroke="#6350D6" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12.4 15.7H16.8L12.4 20.0H16.8" fill="none" stroke="#EB3F82" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'palms_up':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <path
            d="M4.5 14.5C4.5 18 7.5 20.1 10.6 20.1C11.5 20.1 11.9 19.3 11.9 18.4V11.2C11.9 10.3 10.4 10.3 10.4 11.2V14.4L9.2 13.2V9.5C9.2 8.6 7.7 8.6 7.7 9.5V13.8L6.5 12.6V10.5C6.5 9.6 5.1 9.6 5.1 10.5V14.5H4.5Z"
            fill="#FFD4B2"
            stroke="#A85B32"
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
          <path
            d="M19.5 14.5C19.5 18 16.5 20.1 13.4 20.1C12.5 20.1 12.1 19.3 12.1 18.4V11.2C12.1 10.3 13.6 10.3 13.6 11.2V14.4L14.8 13.2V9.5C14.8 8.6 16.3 8.6 16.3 9.5V13.8L17.5 12.6V10.5C17.5 9.6 18.9 9.6 18.9 10.5V14.5H19.5Z"
            fill="#FFD4B2"
            stroke="#A85B32"
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
          <path d="M12 4.4L12.7 5.9L14.2 6.6L12.7 7.3L12 8.8L11.3 7.3L9.8 6.6L11.3 5.9Z" fill="#FFD426" stroke="#C47800" strokeWidth="0.6" strokeLinejoin="round" />
        </svg>
      );

    case 'baby_bottle':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <g transform="rotate(28 12 12)">
            <path d="M10.3 3.3C10.3 2.3 13.7 2.3 13.7 3.3L14.3 6.2H9.7Z" fill="#FFCE45" stroke="#B8760A" strokeWidth="1.4" />
            <rect x="8.5" y="6.2" width="7.0" height="2.5" rx="1.1" fill="#4DB8FF" stroke="#156EB8" strokeWidth="1.4" />
            <rect x="8.0" y="8.7" width="8.0" height="11.5" rx="2.4" fill="#FFFFFF" stroke="#1E8FE5" strokeWidth="1.5" />
            <rect x="8.7" y="12.2" width="6.6" height="7.2" rx="1.7" fill="#FFF0A8" />
            <line x1="9.6" y1="11.6" x2="11.7" y2="11.6" stroke="#1E8FE5" strokeWidth="1.35" strokeLinecap="round" />
            <line x1="9.6" y1="14.2" x2="11.7" y2="14.2" stroke="#1E8FE5" strokeWidth="1.35" strokeLinecap="round" />
            <line x1="9.6" y1="16.8" x2="11.7" y2="16.8" stroke="#1E8FE5" strokeWidth="1.35" strokeLinecap="round" />
          </g>
        </svg>
      );

    case 'beer_mug':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <path d="M16.2 10.2H18.5C19.6 10.2 20.3 11 20.3 12.1V15.4C20.3 16.5 19.6 17.3 18.5 17.3H16.2" fill="none" stroke="#B36F08" strokeWidth="1.75" strokeLinecap="round" />
          <rect x="5.3" y="8.4" width="11.0" height="11.5" rx="2.0" fill="#FFCA28" stroke="#B36F08" strokeWidth="1.55" />
          <path
            d="M5.3 8.6C5.1 6.4 7.2 5.0 9.0 5.9C10.0 4.4 12.6 4.4 13.6 5.9C15.6 5.2 17.3 6.7 16.6 8.8H5.3Z"
            fill="#FFFFFF"
            stroke="#4CA2E0"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <line x1="8.6" y1="11.4" x2="8.6" y2="17.1" stroke="#FFF9D6" strokeWidth="1.55" strokeLinecap="round" />
          <line x1="12.3" y1="11.4" x2="12.3" y2="17.1" stroke="#FFF9D6" strokeWidth="1.55" strokeLinecap="round" />
        </svg>
      );

    case 'car':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <path
            d="M5.2 11.4L7.4 7.0C7.9 6.1 8.8 5.6 9.8 5.6H14.6C15.6 5.6 16.5 6.1 17.0 7.0L19.0 11.4"
            fill="#C7EBFF"
            stroke="#156EB8"
            strokeWidth="1.55"
            strokeLinejoin="round"
          />
          <rect x="3.3" y="11.0" width="17.4" height="5.9" rx="2.2" fill="#32A8F7" stroke="#156EB8" strokeWidth="1.55" />
          <circle cx="7.4" cy="17.3" r="2.3" fill="#3B314A" stroke="#FFFFFF" strokeWidth="1.3" />
          <circle cx="16.6" cy="17.3" r="2.3" fill="#3B314A" stroke="#FFFFFF" strokeWidth="1.3" />
          <circle cx="5.2" cy="13.8" r="1.15" fill="#FFE03D" />
        </svg>
      );

    case 'dash':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <path d="M3.8 9.4H13.5C15.3 9.4 16.3 8.0 15.7 6.6C15.2 5.4 13.5 5.2 12.6 6.2" fill="none" stroke="#1E8FE5" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M3.0 13.0H17.0C19.0 13.0 20.2 11.3 19.5 9.5" fill="none" stroke="#5CC2FF" strokeWidth="2.0" strokeLinecap="round" />
          <path d="M5.4 16.6H14.6C16.3 16.6 17.3 18.0 16.6 19.3" fill="none" stroke="#FF4F93" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'party_popper':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <path d="M4.0 20.0L8.3 9.5L14.5 15.7L4.0 20.0Z" fill="#FFD23F" stroke="#B8760A" strokeWidth="1.55" strokeLinejoin="round" />
          <path d="M6.9 13.1L10.9 17.1" stroke="#FF458F" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M12.5 8.4Q14.6 5.2 17.7 6.0" fill="none" stroke="#1E8FE5" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M15.6 12.5Q18.8 11.9 20.2 14.6" fill="none" stroke="#FF458F" strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="13.5" cy="4.7" r="1.35" fill="#FF458F" />
          <circle cx="19.3" cy="9.2" r="1.35" fill="#1E8FE5" />
          <path d="M16.2 3.0L16.8 4.3L18.1 4.9L16.8 5.5L16.2 6.8L15.6 5.5L14.3 4.9L15.6 4.3Z" fill="#FFD426" stroke="#C47800" strokeWidth="0.5" />
        </svg>
      );

    case 'soccer':
      return (
        <svg viewBox="0 0 24 24" shapeRendering="geometricPrecision" aria-hidden="true" className={className}>
          <circle cx="12" cy="12" r="8.9" fill="#FFFFFF" stroke="#1E8FE5" strokeWidth="1.6" />
          <polygon points="12,8.3 15.4,10.7 14.1,14.6 9.9,14.6 8.6,10.7" fill="#3B314A" />
          <line x1="12" y1="8.3" x2="12" y2="3.3" stroke="#5B506B" strokeWidth="1.35" />
          <line x1="15.4" y1="10.7" x2="20.2" y2="9.1" stroke="#5B506B" strokeWidth="1.35" />
          <line x1="8.6" y1="10.7" x2="3.8" y2="9.1" stroke="#5B506B" strokeWidth="1.35" />
          <line x1="14.1" y1="14.6" x2="17.2" y2="19.3" stroke="#5B506B" strokeWidth="1.35" />
          <line x1="9.9" y1="14.6" x2="6.8" y2="19.3" stroke="#5B506B" strokeWidth="1.35" />
        </svg>
      );
  }
};

export const PastelEmojiIcon: React.FC<{
  emoji: string;
  className?: string;
}> = ({ emoji, className }) => {
  const segments = tokenizePastelEmojiText(emoji);
  const firstEmoji = segments.find((s) => s.type === 'emoji' && s.key);
  if (!firstEmoji || !firstEmoji.key) {
    return <span className={className}>{emoji}</span>;
  }
  return (
    <span className="inline-flex items-center align-middle">
      <PastelEmojiArtwork emojiKey={firstEmoji.key} raw={firstEmoji.raw} className={className} />
      <span className="sr-only">{emoji}</span>
    </span>
  );
};

/**
 * Renders any text string containing emojis cleanly by replacing native OS color emojis
 * with bright, color-harmonized pastel nursery SVG illustrations while keeping exact screen-reader
 * & searchable text parity via .sr-only spans.
 */
export const PastelEmojiText: React.FC<{
  text: string;
  emojiClassName?: string;
}> = ({ text, emojiClassName }) => {
  const segments = tokenizePastelEmojiText(text);
  if (segments.length === 0) return null;

  return (
    <>
      {segments.map((seg, idx) =>
        seg.type === 'emoji' && seg.key ? (
          <span key={`pe-${idx}`} className="inline-flex items-center align-middle mx-[0.06em]">
            <PastelEmojiArtwork
              emojiKey={seg.key}
              raw={seg.raw}
              className={emojiClassName}
            />
            <span className="sr-only">{seg.raw}</span>
          </span>
        ) : (
          <React.Fragment key={`pt-${idx}`}>{seg.raw}</React.Fragment>
        )
      )}
    </>
  );
};
