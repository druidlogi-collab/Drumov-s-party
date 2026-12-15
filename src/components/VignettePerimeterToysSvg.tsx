import React from 'react';
import {
  getEdgeCollageToys,
  ORIGINAL_EDGE_SPARKLES,
  ORIGINAL_VIGNETTE_CLOUDS,
  VIGNETTE_VIEWBOX_W,
  VIGNETTE_VIEWBOX_H,
  type VignetteEdgeToyType,
} from '../utils/vignetteFrameLayout';

interface VignettePerimeterToysSvgProps {
  leftIsBoy: boolean;
  rightIsBoy: boolean;
  className?: string;
}

const EdgeToyGlyph: React.FC<{
  toyType: VignetteEdgeToyType;
  isBoySide: boolean;
}> = ({ toyType, isBoySide }) => {
  const fill = isBoySide ? '#BBE3FD' : '#FFD3E6';
  const soft = isBoySide ? '#E1F3FF' : '#FFEBF4';
  const stroke = isBoySide ? '#4A98D4' : '#DF78A4';
  const accent = isBoySide ? '#6BB7E8' : '#F28BB4';

  switch (toyType) {
    case 'crescent_moon':
      return (
        <path
          d="M21 5 A11.5 11.5 0 1 0 28 24 A9 9 0 1 1 21 5 Z"
          fill="#FFE680"
          stroke="#E0A838"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
      );

    case 'star_badge':
      return (
        <>
          <circle cx="18" cy="17" r="14" fill="#8FD0F8" stroke="#4D9BD6" strokeWidth="1.6" />
          <path
            d="M18 7 L20.8 13 L27.5 13.8 L22.5 18.2 L23.8 24.8 L18 21.5 L12.2 24.8 L13.5 18.2 L8.5 13.8 L15.2 13 Z"
            fill="#FFE57A"
            stroke="#E0A240"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
        </>
      );

    case 'spaceship':
      return (
        <>
          <path d="M15.2 27.5 Q18 33.8 20.8 27.5 Z" fill="#FFE27A" stroke="#EE9E38" strokeWidth="1.1" />
          <path
            d="M10.5 20.5 L3.8 27.8 L12.2 26 Z"
            fill="#FFE694"
            stroke="#4D9BD6"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M25.5 20.5 L32.2 27.8 L23.8 26 Z"
            fill="#FFE694"
            stroke="#4D9BD6"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M18 2 C26.6 10.5 26.6 23.5 18 28.2 C9.4 23.5 9.4 10.5 18 2 Z"
            fill="#E8F6FF"
            stroke="#4D9BD6"
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <path
            d="M18 2 C22.2 6.8 23 10.5 18 10.5 C13 10.5 13.8 6.8 18 2 Z"
            fill="#74C1F2"
            stroke="#4D9BD6"
            strokeWidth="1.25"
          />
          <circle cx="18" cy="17.2" r="4.6" fill="#9ED6FA" stroke="#4D9BD6" strokeWidth="1.45" />
        </>
      );

    case 'planet':
      return (
        <>
          <circle cx="18" cy="17" r="8.8" fill="#BAE4FF" stroke="#4D9BD6" strokeWidth="1.55" />
          <ellipse
            cx="18"
            cy="17"
            rx="15.5"
            ry="4.8"
            fill="none"
            stroke="#FFE27A"
            strokeWidth="2.2"
            transform="rotate(-18 18 17)"
          />
        </>
      );

    case 'bottle':
      return (
        <>
          <path d="M15 6.8 C15 1.5 21 1.5 21 6.8 Z" fill="#FFE88C" stroke="#D9983E" strokeWidth="1.25" />
          <rect
            x="10.5"
            y="6.8"
            width="15"
            height="4.5"
            rx="2.2"
            fill={accent}
            stroke={stroke}
            strokeWidth="1.35"
          />
          <rect
            x="9.5"
            y="11.3"
            width="17"
            height="20.2"
            rx="5.5"
            fill="#FFFFFF"
            stroke={stroke}
            strokeWidth="1.55"
          />
          <rect x="11.2" y="18" width="13.6" height="11.6" rx="3.5" fill={fill} />
          <path
            d="M18 22.2 C16.8 20.6 14.5 21.8 16 24.2 L18 26.5 L20 24.2 C21.5 21.8 19.2 20.6 18 22.2 Z"
            fill={accent}
          />
        </>
      );

    case 'pacifier':
      return (
        <>
          <circle cx="18" cy="24.5" r="7.8" fill="none" stroke={stroke} strokeWidth="2.6" />
          <path
            d="M5.2 14 C5.2 8.2 13.5 9.5 18 11.6 C22.5 9.5 30.8 8.2 30.8 14 C30.8 20 24 21.5 18 20.6 C12 21.5 5.2 20 5.2 14 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M13.6 11.5 C13.6 3.5 22.4 3.5 22.4 11.5 Z"
            fill="#FFEA9F"
            stroke="#E0A745"
            strokeWidth="1.4"
          />
          <circle cx="18" cy="15.5" r="3.8" fill="#FFFFFF" stroke={stroke} strokeWidth="1.35" />
          <circle cx="18" cy="15.5" r="1.6" fill={accent} />
        </>
      );

    case 'stroller':
      return (
        <>
          <path d="M4.2 12.5 L8.2 18" stroke={stroke} strokeWidth="2.1" strokeLinecap="round" />
          <circle cx="3.8" cy="11.5" r="2.2" fill="#FFFFFF" stroke={stroke} strokeWidth="1.35" />
          <path
            d="M8.2 18 H31.5 C31.5 26.2 25.5 29 19.5 29 C12.8 29 8.2 25.8 8.2 18 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M19.5 4.8 C27.2 4.8 31.5 10.2 31.5 18 H19.5 Z"
            fill={soft}
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="13" cy="30.4" r="3.6" fill="#FFFFFF" stroke="#5A5266" strokeWidth="1.55" />
          <circle cx="13" cy="30.4" r="1.5" fill={stroke} />
          <circle cx="26" cy="30.4" r="3.6" fill="#FFFFFF" stroke="#5A5266" strokeWidth="1.55" />
          <circle cx="26" cy="30.4" r="1.5" fill={stroke} />
        </>
      );

    case 'star_block':
      return (
        <>
          <rect x="4" y="3" width="28" height="28" rx="6" fill="#FFFFFF" stroke={stroke} strokeWidth="1.6" />
          <rect x="7.5" y="6.5" width="21" height="21" rx="4" fill={soft} stroke={accent} strokeWidth="1.15" />
          <path
            d="M18 10 L19.8 14.5 L24.7 14.8 L21 18 L22.1 22.7 L18 20.1 L13.9 22.7 L15 18 L11.3 14.8 L16.2 14.5 Z"
            fill="#FFE26A"
            stroke="#D6962C"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
        </>
      );

    case 'pink_heart':
      return (
        <path
          d="M18 30 C18 30 4 21 4 12 C4 6.8 8.2 4 12.6 5.8 C15.4 7 18 10 18 10 C18 10 20.6 7 23.4 5.8 C27.8 4 32 6.8 32 12 C32 21 18 30 18 30 Z"
          fill="#FFA8CB"
          stroke="#DE6E9B"
          strokeWidth="1.55"
          strokeLinejoin="round"
        />
      );

    case 'crown':
      return (
        <>
          <path
            d="M4 25.5 L2.5 8.5 L11.5 16.5 L18 5.5 L24.5 16.5 L33.5 8.5 L32 25.5 Z"
            fill="#FFE675"
            stroke="#EA78A4"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <circle cx="2.5" cy="7.2" r="2.2" fill="#FFF7FB" stroke="#EA78A4" strokeWidth="1.2" />
          <circle cx="18" cy="4.2" r="2.4" fill="#FFF7FB" stroke="#EA78A4" strokeWidth="1.2" />
          <circle cx="33.5" cy="7.2" r="2.2" fill="#FFF7FB" stroke="#EA78A4" strokeWidth="1.2" />
        </>
      );

    case 'bow_mini':
      return (
        <>
          <path
            d="M16.5 16.5 C6 6 2 10 3.5 17 C5 23 11.5 21 16.5 17 Z"
            fill="#FFD6E8"
            stroke="#DE6E9B"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M19.5 16.5 C30 6 34 10 32.5 17 C31 23 24.5 21 19.5 17 Z"
            fill="#FFD6E8"
            stroke="#DE6E9B"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="17" r="3.6" fill="#FFE996" stroke="#DE6E9B" strokeWidth="1.4" />
        </>
      );

    case 'heart_block_pink':
      return (
        <>
          <rect x="4" y="3" width="28" height="28" rx="6" fill="#FFCBE0" stroke="#DF78A4" strokeWidth="1.6" />
          <rect x="8.5" y="7.5" width="19" height="19" rx="3.5" fill="#FFF8FC" stroke="#F4ADC9" strokeWidth="1.15" />
          <path
            d="M18 22.5 C18 22.5 12 18.6 12 14.8 C12 12.6 13.8 11.4 15.6 12.2 C16.8 12.8 18 14 18 14 C18 14 19.2 12.8 20.4 12.2 C22.2 11.4 24 12.6 24 14.8 C24 18.6 18 22.5 18 22.5 Z"
            fill="#F07AA7"
          />
        </>
      );

    case 'heart_badge_pink':
      return (
        <>
          <rect x="4" y="4" width="28" height="26" rx="6.5" fill="#FFF8FC" stroke="#DF78A4" strokeWidth="1.55" />
          <path
            d="M18 23 C18 23 10.5 18.2 10.5 13.8 C10.5 11.2 12.7 9.8 14.8 10.8 C16.4 11.5 18 13.2 18 13.2 C18 13.2 19.6 11.5 21.2 10.8 C23.3 9.8 25.5 11.2 25.5 13.8 C25.5 18.2 18 23 18 23 Z"
            fill="#F27BA8"
          />
        </>
      );

    case 'flower':
      return (
        <>
          <circle cx="18" cy="7.5" r="5.5" fill="#FFE4F0" stroke="#EA7EA8" strokeWidth="1.35" />
          <circle cx="27" cy="14" r="5.5" fill="#FFF0F7" stroke="#EA7EA8" strokeWidth="1.35" />
          <circle cx="23.5" cy="24" r="5.5" fill="#FFE4F0" stroke="#EA7EA8" strokeWidth="1.35" />
          <circle cx="12.5" cy="24" r="5.5" fill="#FFF0F7" stroke="#EA7EA8" strokeWidth="1.35" />
          <circle cx="9" cy="14" r="5.5" fill="#FFE4F0" stroke="#EA7EA8" strokeWidth="1.35" />
          <circle cx="18" cy="16.8" r="5.2" fill="#FFE87A" stroke="#E0A240" strokeWidth="1.3" />
        </>
      );

    case 'bunny':
      return (
        <>
          <ellipse
            cx="12.5"
            cy="9.8"
            rx="3.9"
            ry="9"
            fill="#FFF5F9"
            stroke="#EA7EA8"
            strokeWidth="1.45"
            transform="rotate(-8 12.5 9.8)"
          />
          <ellipse
            cx="23.5"
            cy="9.8"
            rx="3.9"
            ry="9"
            fill="#FFF5F9"
            stroke="#EA7EA8"
            strokeWidth="1.45"
            transform="rotate(8 23.5 9.8)"
          />
          <ellipse
            cx="12.5"
            cy="10.2"
            rx="1.8"
            ry="5.5"
            fill="#FFCCE1"
            transform="rotate(-8 12.5 10.2)"
          />
          <ellipse
            cx="23.5"
            cy="10.2"
            rx="1.8"
            ry="5.5"
            fill="#FFCCE1"
            transform="rotate(8 23.5 10.2)"
          />
          <circle cx="18" cy="22" r="10.8" fill="#FFF9FC" stroke="#EA7EA8" strokeWidth="1.45" />
          <circle cx="14.2" cy="20.5" r="1.5" fill="#4A4254" />
          <circle cx="21.8" cy="20.5" r="1.5" fill="#4A4254" />
          <ellipse cx="18" cy="23.2" rx="2" ry="1.4" fill="#F07AA7" />
          <circle cx="12" cy="23.8" r="2" fill="#FFBBD6" opacity="0.7" />
          <circle cx="24" cy="23.8" r="2" fill="#FFBBD6" opacity="0.7" />
          <path d="M23.8 13.5 L28 11.6 L28 15.5 Z" fill="#F48FB1" />
          <path d="M23.8 13.5 L19.6 11.6 L19.6 15.5 Z" fill="#F48FB1" />
        </>
      );

    case 'heart_rattle':
      return (
        <>
          <rect x="15.5" y="16.5" width="5" height="14" rx="2.5" fill="#FFE69A" stroke="#DF78A4" strokeWidth="1.35" />
          <circle cx="18" cy="30" r="3.4" fill="#FFD3E6" stroke="#DF78A4" strokeWidth="1.35" />
          <circle cx="18" cy="10.5" r="8.8" fill="#FF9DC4" stroke="#DF78A4" strokeWidth="1.45" />
          <path
            d="M18 14.5 C18 14.5 13 11.4 13 8.4 C13 6.6 14.6 5.6 16.2 6.4 C17.1 6.9 18 7.8 18 7.8 C18 7.8 18.9 6.9 19.8 6.4 C21.4 5.6 23 6.6 23 8.4 C23 11.4 18 14.5 18 14.5 Z"
            fill="#FFFFFF"
          />
        </>
      );

    case 'teddy':
      return (
        <>
          <circle
            cx="9.8"
            cy="9"
            r="5"
            fill={isBoySide ? '#E3B993' : '#FFE898'}
            stroke={stroke}
            strokeWidth="1.35"
          />
          <circle
            cx="26.2"
            cy="9"
            r="5"
            fill={isBoySide ? '#E3B993' : '#FFE898'}
            stroke={stroke}
            strokeWidth="1.35"
          />
          <circle
            cx="18"
            cy="18.2"
            r="11.2"
            fill={isBoySide ? '#EECA9F' : '#FFF0B8'}
            stroke={stroke}
            strokeWidth="1.45"
          />
          <ellipse cx="18" cy="21.4" rx="5.2" ry="3.8" fill="#FFF7EE" />
          <circle cx="14.2" cy="16.2" r="1.5" fill="#4A4453" />
          <circle cx="21.8" cy="16.2" r="1.5" fill="#4A4453" />
          <ellipse cx="18" cy="20" rx="2" ry="1.4" fill="#4A4453" />
          <path d="M12.5 28.2 L18 30.6 L12.5 33 Z" fill={accent} />
          <path d="M23.5 28.2 L18 30.6 L23.5 33 Z" fill={accent} />
        </>
      );

    case 'star_rattle':
      return (
        <>
          <rect x="15.5" y="16.5" width="5" height="13.5" rx="2.5" fill="#BAE4FF" stroke="#4D9BD6" strokeWidth="1.35" />
          <circle cx="18" cy="30" r="3.4" fill="#FFE680" stroke="#4D9BD6" strokeWidth="1.35" />
          <circle cx="18" cy="10.5" r="8.8" fill="#82CBF8" stroke="#4D9BD6" strokeWidth="1.45" />
          <path
            d="M18 4.8 L19.8 8.6 L24 9.1 L20.9 11.9 L21.7 16 L18 13.9 L14.3 16 L15.1 11.9 L12 9.1 L16.2 8.6 Z"
            fill="#FFE87A"
          />
        </>
      );

    case 'pyramid_cake':
      return (
        <>
          <rect x="5" y="23.5" width="26" height="6.5" rx="3.2" fill="#FF7FB0" stroke="#DF6B9B" strokeWidth="1.35" />
          <rect x="8.5" y="17" width="19" height="6.5" rx="3.2" fill="#FFE88A" stroke="#E0A845" strokeWidth="1.25" />
          <rect x="12" y="11" width="12" height="6" rx="3" fill="#FFF7FB" stroke="#DF6B9B" strokeWidth="1.25" />
          <path
            d="M18 10.8 C18 10.8 14.2 8.2 14.2 5.6 C14.2 4.1 15.5 3.3 16.8 3.9 C17.5 4.2 18 5 18 5 C18 5 18.5 4.2 19.2 3.9 C20.5 3.3 21.8 4.1 21.8 5.6 C21.8 8.2 18 10.8 18 10.8 Z"
            fill="#FF6B9D"
          />
        </>
      );

    case 'circle_badge_girl':
      return (
        <>
          <circle cx="18" cy="17" r="11" fill="#FFF4B8" stroke="#E06E9C" strokeWidth="1.5" />
          <path
            d="M18 10.5 L18 23.5 M11.5 17 L24.5 17"
            stroke="#F088B0"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </>
      );

    case 'toy_car':
      return (
        <>
          <path
            d="M7 19 L10.5 10.5 C11.5 8.2 13.8 7.5 17 7.5 H22 C24.8 7.5 27 8.5 28 11 L30 16 H32.5 C34 16 34.5 18 34.5 21.5 C34.5 23.8 33.5 25 31.5 25 H5.5 C3.5 25 2.5 23.5 2.5 21.5 C2.5 19.5 4.2 19 7 19 Z"
            fill="#BBE3FD"
            stroke="#4A98D4"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M12.2 10.2 H18.2 V15.5 H10.2 Z" fill="#FFFFFF" stroke="#4A98D4" strokeWidth="1.15" />
          <path d="M20.2 10.2 H25.2 L27.2 15.5 H20.2 Z" fill="#FFFFFF" stroke="#4A98D4" strokeWidth="1.15" />
          <circle cx="10.5" cy="26.5" r="4.2" fill="#FFFFFF" stroke="#4A4453" strokeWidth="1.6" />
          <circle cx="10.5" cy="26.5" r="1.7" fill="#6BB7E8" />
          <circle cx="26.5" cy="26.5" r="4.2" fill="#FFFFFF" stroke="#4A4453" strokeWidth="1.6" />
          <circle cx="26.5" cy="26.5" r="1.7" fill="#6BB7E8" />
        </>
      );

    case 'airplane':
      return (
        <>
          <path d="M13 13 L18 4.5 L22.5 13 Z" fill="#FFE680" stroke="#4A98D4" strokeWidth="1.35" strokeLinejoin="round" />
          <path
            d="M4.5 13 L8.5 16.5 L4.5 21.5 H9.5 L12 18 H26.5 C30 18 32 16 32 14.5 C32 12.8 29.8 11.5 26 11.5 H11 L8 8 H4.5 Z"
            fill="#BBE3FD"
            stroke="#4A98D4"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M12.5 18.2 L17 26.5 L21 26.5 L19 18.2 Z" fill="#8CCEF8" stroke="#4A98D4" strokeWidth="1.35" strokeLinejoin="round" />
          <circle cx="23.5" cy="14.5" r="2.1" fill="#FFFFFF" stroke="#4A98D4" strokeWidth="1.15" />
          <circle cx="18.2" cy="14.5" r="1.8" fill="#FFFFFF" stroke="#4A98D4" strokeWidth="1.15" />
          <line x1="33" y1="9.5" x2="33" y2="20" stroke="#E0A240" strokeWidth="2" strokeLinecap="round" />
          <circle cx="32.5" cy="14.5" r="1.8" fill="#FFE680" stroke="#E0A240" strokeWidth="1.1" />
        </>
      );

    case 'sailboat':
      return (
        <>
          <path d="M18 4 V20.5" stroke="#4A98D4" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M18 5 L29.5 18.5 H18 Z" fill="#FFF9E6" stroke="#4A98D4" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M16.5 7.5 L7.5 18.5 H16.5 Z" fill="#FFE680" stroke="#E0A240" strokeWidth="1.3" strokeLinejoin="round" />
          <path
            d="M4.5 21.5 H31.5 L27.5 28.5 C26.8 29.6 25.5 30 24 30 H12 C10.5 30 9.2 29.6 8.5 28.5 Z"
            fill="#7CC4F2"
            stroke="#4A98D4"
            strokeWidth="1.55"
            strokeLinejoin="round"
          />
          <path d="M6 31.5 Q12 29.5 18 31.5 T30 31.5" fill="none" stroke="#8FD0F8" strokeWidth="1.6" strokeLinecap="round" />
        </>
      );

    case 'toy_train':
      return (
        <>
          <rect x="7" y="6" width="5" height="6.5" rx="1.5" fill="#FFE680" stroke="#4A98D4" strokeWidth="1.35" />
          <circle cx="8" cy="3.5" r="2.2" fill="#FFFFFF" stroke="#8FD0F8" strokeWidth="1.1" />
          <circle cx="12.5" cy="2.6" r="1.7" fill="#FFFFFF" stroke="#8FD0F8" strokeWidth="1.0" />
          <rect x="19" y="7.5" width="12" height="10" rx="2.5" fill="#E1F3FF" stroke="#4A98D4" strokeWidth="1.45" />
          <rect x="21.5" y="10" width="6.5" height="5" rx="1.2" fill="#FFFFFF" stroke="#4A98D4" strokeWidth="1.1" />
          <path d="M5 13.5 C5 12 6.2 11 8 11 H20.5 V23.5 H5 Z" fill="#8FD0F8" stroke="#4A98D4" strokeWidth="1.5" strokeLinejoin="round" />
          <rect x="19" y="17.5" width="12.5" height="6" rx="1.5" fill="#BBE3FD" stroke="#4A98D4" strokeWidth="1.45" />
          <circle cx="10.5" cy="26.5" r="4.2" fill="#FFE680" stroke="#4A4453" strokeWidth="1.55" />
          <circle cx="10.5" cy="26.5" r="1.5" fill="#4A98D4" />
          <circle cx="24.5" cy="26.5" r="4.6" fill="#FFE680" stroke="#4A4453" strokeWidth="1.55" />
          <circle cx="24.5" cy="26.5" r="1.7" fill="#4A98D4" />
        </>
      );

    case 'bowtie':
      return (
        <>
          <path d="M16 17 L4.5 8.5 C2.8 12.5 2.8 21.5 4.5 25.5 Z" fill="#8FD0F8" stroke="#4A98D4" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M20 17 L31.5 8.5 C33.2 12.5 33.2 21.5 31.5 25.5 Z" fill="#8FD0F8" stroke="#4A98D4" strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="8.5" cy="17" r="1.6" fill="#FFFFFF" opacity="0.9" />
          <circle cx="27.5" cy="17" r="1.6" fill="#FFFFFF" opacity="0.9" />
          <rect x="14.2" y="12.2" width="7.6" height="9.6" rx="3" fill="#BBE3FD" stroke="#4A98D4" strokeWidth="1.55" />
        </>
      );

    case 'unicorn':
      return (
        <>
          <path d="M16.5 10.5 L19 2 L22 10.5 Z" fill="#FFE57A" stroke="#E0A240" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M11 12.5 L8.5 6.5 L14.5 10 Z" fill="#FFEBF4" stroke="#EA7EA8" strokeWidth="1.35" strokeLinejoin="round" />
          <path
            d="M23.5 11.5 C28 11.5 30.5 15 29.5 19.5 C27 17.5 25 16.5 22.5 15 Z"
            fill="#FFA8CB"
            stroke="#DF78A4"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
          <path
            d="M11.5 13 C11.5 9.5 24 9.5 25.5 15 C27.2 20 26.2 27.5 19.5 29.5 C12.8 31 8.5 27.5 8.5 22.5 C8.5 19.5 10.2 16 11.5 13 Z"
            fill="#FFF9FC"
            stroke="#EA7EA8"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <ellipse cx="14.5" cy="24.5" rx="6.2" ry="4.5" fill="#FFE0EE" stroke="#EA7EA8" strokeWidth="1.25" />
          <circle cx="15" cy="17.5" r="1.5" fill="#4A4254" />
          <circle cx="21" cy="17.5" r="1.5" fill="#4A4254" />
          <circle cx="12.2" cy="24.2" r="1.1" fill="#DF78A4" />
          <circle cx="16.8" cy="24.2" r="1.1" fill="#DF78A4" />
        </>
      );

    case 'butterfly':
      return (
        <>
          <path
            d="M17.5 16.5 C12.5 6 4 6 4.5 13.5 C5 18 11 19 17.5 18 Z"
            fill="#FFB3D1"
            stroke="#DF78A4"
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
          <path
            d="M18.5 16.5 C23.5 6 32 6 31.5 13.5 C31 18 25 19 18.5 18 Z"
            fill="#FFB3D1"
            stroke="#DF78A4"
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
          <path
            d="M17.5 19 C11.5 19.5 6.5 23 8.5 27.5 C10.5 31 15.5 27.5 17.5 22 Z"
            fill="#FFE89A"
            stroke="#DF78A4"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M18.5 19 C24.5 19.5 29.5 23 27.5 27.5 C25.5 31 20.5 27.5 18.5 22 Z"
            fill="#FFE89A"
            stroke="#DF78A4"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="10.2" cy="13" r="2" fill="#FFF8FC" />
          <circle cx="25.8" cy="13" r="2" fill="#FFF8FC" />
          <rect x="16.4" y="11" width="3.2" height="14" rx="1.6" fill="#C94B7C" />
          <path d="M17 11 Q14.5 6.5 12 7" fill="none" stroke="#C94B7C" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M19 11 Q21.5 6.5 24 7" fill="none" stroke="#C94B7C" strokeWidth="1.2" strokeLinecap="round" />
        </>
      );

    case 'ballet_shoes':
      return (
        <>
          <path d="M9 12 Q12 6 15.5 11.5" fill="none" stroke="#F07AA7" strokeWidth="1.45" strokeLinecap="round" />
          <path d="M20.5 11.5 Q24 6 27 12" fill="none" stroke="#F07AA7" strokeWidth="1.45" strokeLinecap="round" />
          <ellipse cx="11.5" cy="21" rx="5.2" ry="9.5" transform="rotate(-14 11.5 21)" fill="#FFCBE0" stroke="#DF78A4" strokeWidth="1.45" />
          <ellipse cx="11.5" cy="18.5" rx="2.6" ry="4.5" transform="rotate(-14 11.5 18.5)" fill="#FFF4F9" stroke="#F4A6C1" strokeWidth="1.0" />
          <ellipse cx="24.5" cy="21" rx="5.2" ry="9.5" transform="rotate(14 24.5 21)" fill="#FFCBE0" stroke="#DF78A4" strokeWidth="1.45" />
          <ellipse cx="24.5" cy="18.5" rx="2.6" ry="4.5" transform="rotate(14 24.5 18.5)" fill="#FFF4F9" stroke="#F4A6C1" strokeWidth="1.0" />
          <path d="M8.5 17.5 L14.5 20.5 M14 17 L8.5 20.5" stroke="#DF78A4" strokeWidth="1.15" strokeLinecap="round" />
          <path d="M21.5 17.5 L27.5 20.5 M27 17 L21.5 20.5" stroke="#DF78A4" strokeWidth="1.15" strokeLinecap="round" />
        </>
      );

    case 'magic_wand':
      return (
        <>
          <line x1="16" y1="17" x2="7" y2="30" stroke="#E0A240" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M12.5 19.5 Q8 19.5 6.5 23.5" fill="none" stroke="#F28BB4" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M14.5 21 Q19 22 19.5 26" fill="none" stroke="#F28BB4" strokeWidth="1.5" strokeLinecap="round" />
          <path
            d="M21 3.5 L23.5 9.5 L30 10.2 L25 14.5 L26.5 21 L21 17.5 L15.5 21 L17 14.5 L12 10.2 L18.5 9.5 Z"
            fill="#FFE675"
            stroke="#DF78A4"
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
          <path
            d="M21 14.5 C21 14.5 18 12.6 18 10.6 C18 9.4 19 8.7 20 9.2 C20.5 9.5 21 10.1 21 10.1 C21 10.1 21.5 9.5 22 9.2 C23 8.7 24 9.4 24 10.6 C24 12.6 21 14.5 21 14.5 Z"
            fill="#F07AA7"
          />
        </>
      );
  }
};

export const VignettePerimeterToysSvg: React.FC<VignettePerimeterToysSvgProps> = React.memo(({
  leftIsBoy,
  rightIsBoy,
  className = 'absolute inset-0 w-full h-full pointer-events-none',
}) => {
  const toys = getEdgeCollageToys(leftIsBoy, rightIsBoy);

  return (
    <svg
      viewBox={`0 0 ${VIGNETTE_VIEWBOX_W} ${VIGNETTE_VIEWBOX_H}`}
      className={className}
      aria-hidden="true"
    >
      {ORIGINAL_VIGNETTE_CLOUDS.map((cl) => {
        const isBoySide = cl.side === 'left' ? leftIsBoy : rightIsBoy;
        const stroke = isBoySide ? '#6AB5E8' : '#EA84AE';
        return (
          <g
            key={cl.id}
            transform={`translate(${cl.tx}, ${cl.ty}) scale(${cl.scale})`}
            opacity="0.62"
          >
            <path
              d="M -28 12 C -35 12 -36 1 -28 -2 C -27 -15 -12 -19 -5 -11 C 2 -20 17 -17 20 -5 C 30 -5 34 8 24 14 Z"
              fill="#FFFFFF"
              stroke={stroke}
              strokeWidth="1.1"
              strokeDasharray="3.2 2.4"
              strokeLinejoin="round"
            />
          </g>
        );
      })}

      {ORIGINAL_EDGE_SPARKLES.map((sp, idx) => {
        const isBoySide = sp.side === 'left' ? leftIsBoy : rightIsBoy;
        const stroke = isBoySide ? '#78C1F0' : '#EE96BA';
        const r = sp.r;
        return (
          <path
            key={`sp-${idx}`}
            d={`M ${sp.x} ${sp.y - r} Q ${sp.x} ${sp.y} ${sp.x + r} ${sp.y} Q ${sp.x} ${sp.y} ${sp.x} ${sp.y + r} Q ${sp.x} ${sp.y} ${sp.x - r} ${sp.y} Q ${sp.x} ${sp.y} ${sp.x} ${sp.y - r} Z`}
            fill="#FFFDF5"
            stroke={stroke}
            strokeWidth="0.7"
            opacity="0.9"
          />
        );
      })}

      {toys.map((box) => {
        const isBoySide = box.side === 'left' ? leftIsBoy : rightIsBoy;
        const sx = box.width / 36;
        const sy = box.height / 34;
        const cx = box.width / 2;
        const cy = box.height / 2;
        const mirrorTx =
          box.side === 'right' &&
          (box.toyType === 'stroller' ||
            box.toyType === 'toy_car' ||
            box.toyType === 'airplane' ||
            box.toyType === 'toy_train' ||
            box.toyType === 'sailboat' ||
            box.toyType === 'magic_wand')
            ? ' translate(36, 0) scale(-1, 1)'
            : '';

        return (
          <g
            key={box.id}
            transform={`translate(${box.x}, ${box.y}) rotate(${box.rotationDeg} ${cx} ${cy})`}
            data-testid={`vignette-edge-toy-${box.id}`}
            data-toy-type={box.toyType}
          >
            <g transform={`scale(${sx}, ${sy})${mirrorTx}`}>
              <EdgeToyGlyph toyType={box.toyType} isBoySide={isBoySide} />
            </g>
          </g>
        );
      })}
    </svg>
  );
});
