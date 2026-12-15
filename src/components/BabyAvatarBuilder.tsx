import React from 'react';
import {
  computeBabyAppearanceProfile,
  pickRandomParentFaceShape,
  pickRandomParentBeautyMark,
  pickRandomParentEyebrows,
  pickRandomParentEyelashes,
} from '../utils/revealLogic';
import { INLINE_PARTY_EMBLEM_DATA_URL } from '../utils/emblemDataUrl';

export const PARTY_EMBLEM_SRC = INLINE_PARTY_EMBLEM_DATA_URL;

export const NURSERY_BG_SRC =
  '/assets/aistudio/1796982354935_ef8550a4.jpg';

/**
 * Pure Heart-Only Emblem ("эмблема только из сердечек") for the left side of "Книга предсказаний".
 * Contains zero folder icons, zero footprints, and zero text — only layered pastel pink & blue hearts.
 */
export const HeartOnlyEmblem: React.FC<{ className?: string }> = ({
  className = 'w-12 h-12',
}) => {
  const uid = React.useId().replace(/:/g, '');
  return (
    <div
      data-testid="heart-only-emblem"
      className={`${className} rounded-2xl bg-white border border-dashed border-[#FAD2E1] inline-flex items-center justify-center shrink-0 select-none overflow-hidden`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="w-full h-full">
        <defs>
          <linearGradient id={`pinkWing-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FF9EC2" />
            <stop offset="100%" stopColor="#F48FB1" />
          </linearGradient>
          <linearGradient id={`blueWing-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#8AD2FA" />
            <stop offset="100%" stopColor="#5BB4F0" />
          </linearGradient>
          <linearGradient id={`centerBlend-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#F48FB1" />
            <stop offset="50%" stopColor="#F7A8C4" />
            <stop offset="50%" stopColor="#7CC6F2" />
            <stop offset="100%" stopColor="#5BB4F0" />
          </linearGradient>
        </defs>

        {/* Symmetrical Left Pink Heart & Right Blue Heart */}
        <g transform="translate(22, 31) rotate(-14)">
          <path
            d="M 0 11 C 0 11 -12 3.2 -12 -4.6 C -12 -8.8 -8.6 -11.6 -4.6 -11.6 C -2.1 -11.6 -0.4 -10.2 0 -8.2 C 0.4 -10.2 2.1 -11.6 4.6 -11.6 C 8.6 -11.6 12 -8.8 12 -4.6 C 12 3.2 0 11 0 11 Z"
            fill={`url(#pinkWing-${uid})`}
            stroke="#FFFFFF"
            strokeWidth="1.6"
          />
        </g>

        <g transform="translate(42, 31) rotate(14)">
          <path
            d="M 0 11 C 0 11 -12 3.2 -12 -4.6 C -12 -8.8 -8.6 -11.6 -4.6 -11.6 C -2.1 -11.6 -0.4 -10.2 0 -8.2 C 0.4 -10.2 2.1 -11.6 4.6 -11.6 C 8.6 -11.6 12 -8.8 12 -4.6 C 12 3.2 0 11 0 11 Z"
            fill={`url(#blueWing-${uid})`}
            stroke="#FFFFFF"
            strokeWidth="1.6"
          />
        </g>

        {/* Center Symmetrical Split Pink-Blue Family Heart (matching Drumov's Party emblem heart) */}
        <g transform="translate(32, 35)">
          <path
            d="M 0 13.5 C 0 13.5 -14.5 4 -14.5 -5.5 C -14.5 -10.6 -10.3 -14 -5.6 -14 C -2.5 -14 -0.5 -12.2 0 -9.8 C 0.5 -12.2 2.5 -14 5.6 -14 C 10.3 -14 14.5 -10.6 14.5 -5.5 C 14.5 4 0 13.5 0 13.5 Z"
            fill={`url(#centerBlend-${uid})`}
            stroke="#FFFFFF"
            strokeWidth="2.2"
          />
          {/* Inner white heart contour highlight */}
          <path
            d="M 0 6.8 C 0 6.8 -7.2 1.8 -7.2 -2.8 C -7.2 -5.3 -5.1 -7 -2.8 -7 C -1.2 -7 -0.2 -6.1 0 -4.8 C 0.2 -6.1 1.2 -7 2.8 -7 C 5.1 -7 7.2 -5.3 7.2 -2.8 C 7.2 1.8 0 6.8 0 6.8 Z"
            fill="#FFFFFF"
            opacity="0.88"
          />
        </g>

        {/* Symmetrical Top Crown Hearts */}
        <path
          d="M 32 16.5 C 32 16.5 28 13.6 28 10.8 C 28 9.2 29.2 8 30.6 8 C 31.4 8 31.8 8.5 32 9.2 C 32.2 8.5 32.6 8 33.4 8 C 34.8 8 36 9.2 36 10.8 C 36 13.6 32 16.5 32 16.5 Z"
          fill="#FF7AA8"
        />
        <path
          d="M 20.5 18 C 20.5 18 18 16.1 18 14.3 C 18 13.2 18.8 12.5 19.7 12.5 C 20.2 12.5 20.4 12.8 20.5 13.2 C 20.6 12.8 20.8 12.5 21.3 12.5 C 22.2 12.5 23 13.2 23 14.3 C 23 16.1 20.5 18 20.5 18 Z"
          fill="#56C1F7"
        />
        <path
          d="M 43.5 18 C 43.5 18 41 16.1 41 14.3 C 41 13.2 41.8 12.5 42.7 12.5 C 43.2 12.5 43.4 12.8 43.5 13.2 C 43.6 12.8 43.8 12.5 44.3 12.5 C 45.2 12.5 46 13.2 46 14.3 C 46 16.1 43.5 18 43.5 18 Z"
          fill="#FF8FB8"
        />
      </svg>
    </div>
  );
};

export interface BabyAvatarProps {
  eyeColor: string;
  hairColor: string;
  noseShape: string;
  resemblance: string;
  gait: string;
  character: string;
  humor?: string;
  cuteTraits: string[];
  babyName?: string;
  gender?: 'boy' | 'girl';
  actualGender?: 'boy' | 'girl';
  randomFaceParent?: 'mama' | 'papa';
  randomBrowParent?: 'mama' | 'papa';
  randomEyelashParent?: 'mama' | 'papa';
  randomBeautyMark?: 'mama_chin' | 'papa_cheek';
  accentMode?: 'party' | 'blue' | 'pink';
  size?: 'sm' | 'md' | 'lg';
  showParentBadges?: boolean;
}

export function getEyeHex(eyeColor: string, resemblance = ''): {
  irisOuter: string;
  irisMid: string;
  irisInner: string;
  rim: string;
  label: string;
  shortLabel: string;
  isMamaEyes: boolean;
  isPapaEyes: boolean;
} {
  const profile = computeBabyAppearanceProfile({ eyeColor, resemblance });
  return {
    irisOuter: profile.eyeTrait.irisOuter,
    irisMid: profile.eyeTrait.irisMid,
    irisInner: profile.eyeTrait.irisInner,
    rim: profile.eyeTrait.rim,
    label:
      profile.eyeTrait.variant === 'papa_grey_green'
        ? 'Папины глубокие серо-зелёные глаза'
        : profile.eyeTrait.variant === 'blend_hazel_emerald'
          ? 'Орехово-изумрудные глазки (от мамы и папы!)'
          : 'Мамины карие миндалевидные глаза',
    shortLabel:
      profile.eyeTrait.variant === 'papa_grey_green'
        ? 'Глаза папы (серо-зелёные)'
        : profile.eyeTrait.variant === 'blend_hazel_emerald'
          ? 'Орехово-зелёные глазки'
          : 'Глазки мамы (карие миндалевидные)',
    isMamaEyes: profile.eyeTrait.isMamaEyes,
    isPapaEyes: profile.eyeTrait.isPapaEyes,
  };
}

export function getHairHex(hairColor: string, resemblance = '', gender?: 'boy' | 'girl'): {
  primary: string;
  secondary: string;
  highlight: string;
  style: 'mama_sleek' | 'papa_crop' | 'curly_blend';
} {
  const profile = computeBabyAppearanceProfile({ gender, hairColor, resemblance });
  return {
    primary: profile.hairTrait.primaryHex,
    secondary: profile.hairTrait.secondaryHex,
    highlight: profile.hairTrait.highlightHex,
    style: profile.hairTrait.style,
  };
}

export const BabyAvatarBuilder: React.FC<BabyAvatarProps> = ({
  eyeColor,
  hairColor,
  noseShape,
  resemblance,
  gait,
  character,
  humor = '',
  babyName,
  gender,
  actualGender,
  randomFaceParent,
  randomBrowParent,
  randomEyelashParent,
  randomBeautyMark,
  accentMode = 'party',
  size = 'lg',
  showParentBadges = false,
}) => {
  const [fallbackRandomFace] = React.useState<'mama' | 'papa'>(() =>
    pickRandomParentFaceShape(babyName)
  );
  const [fallbackRandomBrows] = React.useState<'mama' | 'papa'>(() =>
    pickRandomParentEyebrows()
  );
  const [fallbackRandomLashes] = React.useState<'mama' | 'papa'>(() =>
    pickRandomParentEyelashes()
  );
  const [fallbackRandomBeautyMark] = React.useState<'mama_chin' | 'papa_cheek'>(() =>
    pickRandomParentBeautyMark()
  );
  const resLower = resemblance.toLowerCase();

  const isMamaResemblance = resLower.includes('мам') && !resLower.includes('пап');
  const isPapaResemblance = resLower.includes('пап') && !resLower.includes('мам');
  const isFiftyFifty = !isMamaResemblance && !isPapaResemblance;

  const effectiveFaceParent = isMamaResemblance
    ? 'mama'
    : isPapaResemblance
      ? 'papa'
      : randomFaceParent || fallbackRandomFace;
  const effectiveBrowParent = isFiftyFifty ? randomBrowParent || fallbackRandomBrows : undefined;
  const effectiveEyelashParent = randomEyelashParent || fallbackRandomLashes;
  const effectiveBeautyMark =
    randomBeautyMark ||
    (isMamaResemblance
      ? 'mama_chin'
      : isPapaResemblance
        ? 'papa_cheek'
        : fallbackRandomBeautyMark);

  const effectiveGenderProp = actualGender || gender;
  const isBoy =
    effectiveGenderProp === 'boy' ||
    (!effectiveGenderProp && (accentMode === 'blue' || (isPapaResemblance && accentMode !== 'pink')));

  const resolvedGender: 'boy' | 'girl' = isBoy ? 'boy' : 'girl';

  const appearance = computeBabyAppearanceProfile({
    gender: gender || resolvedGender,
    actualGender: resolvedGender,
    resemblance,
    eyeColor,
    hairColor,
    noseChoice: gait,
    authorityChoice: noseShape,
    smileChoice: humor,
    temperament: character,
    randomFaceParent: effectiveFaceParent,
    randomBrowParent: effectiveBrowParent,
    randomEyelashParent: effectiveEyelashParent,
    randomBeautyMark: effectiveBeautyMark,
  });

  const eyeSpec = getEyeHex(eyeColor, resemblance);
  const hairSpec = getHairHex(hairColor, resemblance, resolvedGender);

  const browVariant = appearance.browTrait.variant;
  const noseVariant = appearance.noseTrait.variant;
  const smileVariant = appearance.smileTrait.variant;
  const genderHairStyle = appearance.hairTrait.genderAdaptedStyle;
  const isPapaFace = appearance.faceOval.faceShapeParent === 'papa';

  const sizeClass =
    size === 'sm'
      ? 'w-28 h-28'
      : size === 'md'
        ? 'w-44 h-44 sm:w-48 sm:h-48'
        : 'w-56 h-56 sm:w-64 sm:h-64';

  const ringStroke = isBoy ? '#64B5F6' : '#F48FB1';

  const uid = `${isBoy ? 'b' : 'g'}-${size}-${eyeSpec.isMamaEyes ? 'm' : 'p'}-${genderHairStyle}-${noseVariant}-${appearance.faceOval.faceShapeParent}`;

  return (
    <div
      className="relative flex flex-col items-center justify-center gap-2"
      data-testid="baby-avatar-builder"
      data-gender={resolvedGender}
      data-color-palette={appearance.colorPalette}
      data-cross-gender-adapted={appearance.isCrossGenderAdapted ? 'true' : 'false'}
      data-hair-style={genderHairStyle}
      data-brow-variant={browVariant}
      data-nose-variant={noseVariant}
      data-smile-variant={smileVariant}
      data-face-shape={appearance.faceOval.variant}
      data-face-parent={appearance.faceOval.faceShapeParent}
      data-beauty-mark={appearance.beautyMarkPlacement}
    >
      <div className="relative flex items-center justify-center">
        <svg
          data-testid="baby-avatar-svg"
          viewBox="0 0 280 280"
          className={`${sizeClass} select-none transition-transform duration-200 drop-shadow-[0_10px_22px_rgba(63,57,71,0.14)]`}
          role="img"
          aria-label={`Портрет малыша семьи Друмовых ${babyName || ''}`}
        >
          <defs>
            <linearGradient id={`halo-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={isBoy ? '#C7E7FF' : '#FFD6EA'} />
              <stop offset="50%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor={isBoy ? '#E1F3FF' : '#FFEAF4'} />
            </linearGradient>

            {/* Smooth, even peach-milk infant skin gradient (zero dark outer edge ring!) */}
            <linearGradient id={`babySkin-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFF7F1" />
              <stop offset="55%" stopColor="#FFE9DA" />
              <stop offset="100%" stopColor="#FCDCC8" />
            </linearGradient>

            {/* Soft, natural baby cheeks glow (balanced middle ground) */}
            <radialGradient id={`cheekGlow-${uid}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FA8EA7" stopOpacity={isBoy ? '0.25' : '0.33'} />
              <stop offset="65%" stopColor="#FDBAC9" stopOpacity={isBoy ? '0.11' : '0.15'} />
              <stop offset="100%" stopColor="#FDBAC9" stopOpacity="0" />
            </radialGradient>

            {/* Left & Right Iris Gradients (Mom Nastya's warm chestnut-brown vs Dad Victor's grey-green) */}
            <radialGradient id={`irisL-${uid}`} cx="45%" cy="38%" r="58%">
              <stop offset="0%" stopColor={eyeSpec.irisInner} />
              <stop offset="55%" stopColor={eyeSpec.irisMid} />
              <stop offset="100%" stopColor={eyeSpec.irisOuter} />
            </radialGradient>

            <radialGradient id={`irisR-${uid}`} cx="45%" cy="38%" r="58%">
              <stop
                offset="0%"
                stopColor={
                  isFiftyFifty && eyeColor.includes('сюрприз') ? '#78A390' : eyeSpec.irisInner
                }
              />
              <stop
                offset="55%"
                stopColor={
                  isFiftyFifty && eyeColor.includes('сюрприз') ? '#3E6656' : eyeSpec.irisMid
                }
              />
              <stop
                offset="100%"
                stopColor={
                  isFiftyFifty && eyeColor.includes('сюрприз') ? '#233B32' : eyeSpec.irisOuter
                }
              />
            </radialGradient>

            {/* Warm, soft straight baby hair gradient in Mom's or Dad's natural chestnut shade */}
            <linearGradient id={`hairGrad-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={hairSpec.highlight} />
              <stop offset="45%" stopColor={hairSpec.secondary} />
              <stop offset="100%" stopColor={hairSpec.primary} />
            </linearGradient>

            <linearGradient id={`outfit-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={isBoy ? '#76C4F8' : '#F99BBC'} />
              <stop offset="100%" stopColor={isBoy ? '#4298E0' : '#E56D97'} />
            </linearGradient>
          </defs>

          {/* Outer Medallion Frame */}
          <circle
            cx="140"
            cy="140"
            r="132"
            fill={`url(#halo-${uid})`}
            stroke="#FFFFFF"
            strokeWidth="6"
          />
          <circle
            cx="140"
            cy="140"
            r="123"
            fill="none"
            stroke={ringStroke}
            strokeWidth="2"
            strokeDasharray="6 5"
          />

          {/* Background Hair Layer for Baby Girl (soft straight baby-girl locks framing the cheeks & shoulders — ZERO curls) */}
          {!isBoy && (
            <g data-testid="avatar-girl-back-hair">
              <path
                d="M 48 118 C 44 152, 48 188, 66 206 C 84 206, 94 196, 98 182 L 92 118 Z"
                fill={`url(#hairGrad-${uid})`}
              />
              <path
                d="M 232 118 C 236 152, 232 188, 214 206 C 196 206, 186 196, 182 182 L 188 118 Z"
                fill={`url(#hairGrad-${uid})`}
              />
              <path
                d="M 58 134 C 55 158, 58 180, 68 196 M 222 134 C 225 158, 222 180, 212 196"
                fill="none"
                stroke={hairSpec.highlight}
                strokeWidth="2"
                strokeLinecap="round"
                opacity="0.45"
              />
            </g>
          )}

          {/* Cozy Baby Onesie / Romper Shoulders */}
          <path
            d="M 68 248 C 74 210, 105 198, 140 198 C 175 198, 206 210, 212 248 C 190 266, 166 272, 140 272 C 114 272, 90 266, 68 248 Z"
            fill={`url(#outfit-${uid})`}
          />

          {/* Soft Rounded Baby Bib / Peter Pan Collar */}
          <path
            d="M 96 201 C 102 227, 134 229, 140 217 C 146 229, 178 227, 184 201 C 168 195, 112 195, 96 201 Z"
            fill="#FFFFFF"
            stroke={isBoy ? '#BCE0FD' : '#FAD2E1'}
            strokeWidth="1.5"
          />

          {isBoy ? (
            <g data-testid="avatar-collar-boy">
              <path
                d="M 103 205 Q 120 221 138 213 M 177 205 Q 160 221 142 213"
                fill="none"
                stroke="#84CAFA"
                strokeWidth="1.5"
                strokeDasharray="3 2.5"
                strokeLinecap="round"
              />
            </g>
          ) : (
            <g data-testid="avatar-collar-girl">
              <path
                d="M 103 205 Q 120 221 138 213 M 177 205 Q 160 221 142 213"
                fill="none"
                stroke="#F497B6"
                strokeWidth="1.5"
                strokeDasharray="3 2.5"
                strokeLinecap="round"
              />
              <path
                d="M 140 222 C 135 216, 129 220, 134 226 L 140 232 L 146 226 C 151 220, 145 216, 140 222 Z"
                fill="#F06292"
                stroke="#FFFFFF"
                strokeWidth="1.2"
              />
            </g>
          )}

          {/* Short, Soft Baby Neck */}
          <path
            d="M 122 192 L 122 205 Q 140 211 158 205 L 158 192 Z"
            fill="#F7D5BE"
          />

          {/* Cute Rounded Baby Ears */}
          <g>
            <ellipse
              cx="53"
              cy="144"
              rx="12.5"
              ry="15.5"
              transform="rotate(-4 53 144)"
              fill={`url(#babySkin-${uid})`}
              stroke="#E6B89C"
              strokeWidth="1.5"
            />
            <circle cx="54" cy="145" r="5" fill="#F5C1A8" opacity="0.55" />
            <ellipse
              cx="227"
              cy="144"
              rx="12.5"
              ry="15.5"
              transform="rotate(4 227 144)"
              fill={`url(#babySkin-${uid})`}
              stroke="#E6B89C"
              strokeWidth="1.5"
            />
            <circle cx="226" cy="145" r="5" fill="#F5C1A8" opacity="0.55" />
          </g>

          {/* Baby Head & Plump Cheek Contour (smooth peach-milk infant skin with ZERO chin creases) */}
          <path
            data-testid="avatar-face-contour"
            d={appearance.faceOval.jawContourPath}
            fill={`url(#babySkin-${uid})`}
            stroke="#E6B89C"
            strokeWidth="1.6"
          />

          {/* Plump Rosy Baby Cheeks with Tiny Dewy Highlights */}
          <ellipse cx="81" cy="156" rx="24" ry="15.5" fill={`url(#cheekGlow-${uid})`} />
          <ellipse cx="199" cy="156" rx="24" ry="15.5" fill={`url(#cheekGlow-${uid})`} />
          <ellipse cx="77" cy="151" rx="5.5" ry="2.6" transform="rotate(-12 77 151)" fill="#FFFFFF" opacity="0.65" />
          <ellipse cx="203" cy="151" rx="5.5" ry="2.6" transform="rotate(12 203 151)" fill="#FFFFFF" opacity="0.65" />

          {/* Cute Baby Bow-Tie on Boy Collar */}
          {isBoy && (
            <g data-testid="avatar-boy-bowtie" transform="translate(140, 221)">
              <path
                d="M -11 -5 C -14 -5, -14 5, -11 5 L -1.5 1.5 L -1.5 -1.5 Z"
                fill="#56B4F5"
                stroke="#FFFFFF"
                strokeWidth="1.2"
              />
              <path
                d="M 11 -5 C 14 -5, 14 5, 11 5 L 1.5 1.5 L 1.5 -1.5 Z"
                fill="#56B4F5"
                stroke="#FFFFFF"
                strokeWidth="1.2"
              />
              <circle cx="0" cy="0" r="3.2" fill="#3B8ED8" stroke="#FFFFFF" strokeWidth="1" />
            </g>
          )}

          {/* HAIRSTYLE: Cute Soft Rounded Baby Bangs */}
          {isBoy ? (
            genderHairStyle === 'boy_mama_locks' ? (
              <g data-testid="avatar-hair-mama-boy">
                <path
                  d="M 50 124 C 46 60, 86 30, 140 30 C 194 30, 234 60, 230 124 C 224 100, 214 83, 198 76 C 182 83, 163 81.5, 144 72.5 C 128 82, 108 83, 90 75.5 C 74 82, 58 98, 50 124 Z"
                  fill={`url(#hairGrad-${uid})`}
                />
                <path
                  d="M 128 32 Q 140 19 154 27 Q 146 33 140 34 Z"
                  fill={hairSpec.secondary}
                />
                <path
                  d="M 86 60 Q 140 43 194 60"
                  fill="none"
                  stroke={hairSpec.highlight}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  opacity="0.52"
                />
              </g>
            ) : genderHairStyle === 'boy_curly_crop' ? (
              <g data-testid="avatar-hair-curly-boy">
                <path
                  d="M 50 124 C 46 60, 86 30, 140 30 C 194 30, 234 60, 230 124 C 224 100, 214 83, 198 76 C 182 83, 164 81, 148 73 C 132 82, 110 83, 92 75 C 74 82, 58 98, 50 124 Z"
                  fill={`url(#hairGrad-${uid})`}
                />
                <path
                  d="M 128 32 Q 140 19 154 27 Q 146 33 140 34 Z"
                  fill={hairSpec.secondary}
                />
                <path
                  d="M 86 60 Q 140 43 194 60"
                  fill="none"
                  stroke={hairSpec.highlight}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  opacity="0.52"
                />
              </g>
            ) : (
              <g data-testid="avatar-hair-papa-crop">
                <path
                  d="M 50 124 C 47 59, 86 31, 140 31 C 194 31, 233 59, 230 124 C 224 98, 215 80, 203 73 C 193 79, 181 79, 171 72 C 161 79, 149 80, 140 72 C 131 80, 119 79, 109 72 C 99 79, 87 79, 77 73 C 65 80, 56 98, 50 124 Z"
                  fill={`url(#hairGrad-${uid})`}
                />
                <path
                  d="M 128 32 Q 140 19 154 27 Q 146 33 140 34 Z"
                  fill={hairSpec.secondary}
                />
                <path
                  d="M 88 58 Q 140 44 192 58"
                  fill="none"
                  stroke={hairSpec.highlight}
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  opacity="0.48"
                />
              </g>
            )
          ) : genderHairStyle === 'girl_papa_soft_waves' ? (
            <g data-testid="avatar-hair-papa-girl">
              <path
                d="M 48 128 C 44 58, 86 28, 140 28 C 194 28, 236 58, 232 128 C 225 100, 214 83, 198 75 C 182 83, 160 83, 140 74 C 120 83, 98 83, 82 75 C 66 83, 55 100, 48 128 Z"
                fill={`url(#hairGrad-${uid})`}
              />
              <path
                d="M 84 58 Q 140 43 196 58"
                fill="none"
                stroke={hairSpec.highlight}
                strokeWidth="2.6"
                strokeLinecap="round"
                opacity="0.5"
              />
              <g transform="translate(190, 62) rotate(12)">
                <path
                  d="M 0 0 C -14 -11, -18 8, 0 4.5 C 18 8, 14 -11, 0 0 Z"
                  fill="#FF85B3"
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                />
                <circle cx="0" cy="1.6" r="3.5" fill="#FFE082" stroke="#FFFFFF" strokeWidth="1" />
              </g>
            </g>
          ) : genderHairStyle === 'girl_curly_blend' ? (
            <g data-testid="avatar-hair-curly-girl">
              <path
                d="M 48 128 C 44 58, 86 28, 140 28 C 194 28, 236 58, 232 128 C 225 100, 214 83, 198 75 C 182 84, 160 84, 140 74 C 120 84, 98 84, 82 75 C 66 83, 55 100, 48 128 Z"
                fill={`url(#hairGrad-${uid})`}
              />
              <path
                d="M 86 58 Q 140 43 194 58"
                fill="none"
                stroke={hairSpec.highlight}
                strokeWidth="2.8"
                strokeLinecap="round"
                opacity="0.55"
              />
              <g transform="translate(190, 62) rotate(12)">
                <path
                  d="M 0 0 C -14 -11, -18 8, 0 4.5 C 18 8, 14 -11, 0 0 Z"
                  fill="#FF85B3"
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                />
                <circle cx="0" cy="1.6" r="3.5" fill="#FFE082" stroke="#FFFFFF" strokeWidth="1" />
              </g>
            </g>
          ) : (
            <g data-testid="avatar-hair-mama-sleek">
              <path
                d="M 48 128 C 44 58, 86 28, 140 28 C 194 28, 236 58, 232 128 C 225 100, 214 83, 198 75 C 182 84, 161 83.5, 140 72 C 119 83.5, 98 84, 82 75 C 66 83, 55 100, 48 128 Z"
                fill={`url(#hairGrad-${uid})`}
              />
              <path
                d="M 86 58 Q 140 43 194 58"
                fill="none"
                stroke={hairSpec.highlight}
                strokeWidth="2.8"
                strokeLinecap="round"
                opacity="0.58"
              />
              <g transform="translate(192, 62) rotate(12)">
                <path
                  d="M 0 0 C -14 -11, -18 8, 0 4.5 C 18 8, 14 -11, 0 0 Z"
                  fill="#FF85B3"
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                />
                <circle cx="0" cy="1.6" r="3.5" fill="#FFE082" stroke="#FFFFFF" strokeWidth="1" />
              </g>
            </g>
          )}

          {/* EYEBROWS: Inherited from Mom (graceful soft arch) or Dad (wider straighter brow) */}
          {browVariant === 'mama_sable_arch' || browVariant === 'mama_boyish_arch' ? (
            <g data-testid={browVariant === 'mama_sable_arch' ? 'avatar-brows-mama' : 'avatar-brows-mama-boy'}>
              <path
                d="M 77 106 Q 97 94.8 115.5 103.5"
                fill="none"
                stroke="#361E14"
                strokeWidth="3.7"
                strokeLinecap="round"
              />
              <path
                d="M 164.5 103.5 Q 183 94.8 203 106"
                fill="none"
                stroke="#361E14"
                strokeWidth="3.7"
                strokeLinecap="round"
              />
            </g>
          ) : (
            <g data-testid={browVariant === 'papa_soft_feminine' ? 'avatar-brows-papa-girl' : 'avatar-brows-papa'}>
              <path
                d="M 74.5 103.5 Q 96 98.8 117 103.8"
                fill="none"
                stroke="#4A3324"
                strokeWidth="4.4"
                strokeLinecap="round"
              />
              <path
                d="M 163 103.8 Q 184 98.8 205.5 103.5"
                fill="none"
                stroke="#4A3324"
                strokeWidth="4.4"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* BABY EYES */}
          {/* Left Baby Eye */}
          <g>
            <path
              d="M 80 116.5 Q 98 109 115 117.5"
              fill="none"
              stroke={eyeSpec.isPapaEyes ? '#D49A7E' : '#DBA386'}
              strokeWidth={eyeSpec.isPapaEyes ? '1.35' : '1.2'}
              strokeLinecap="round"
              opacity={eyeSpec.isPapaEyes ? '0.68' : '0.6'}
            />
            <ellipse
              cx="98"
              cy="132"
              rx={eyeSpec.isMamaEyes ? '20' : '19.2'}
              ry={eyeSpec.isMamaEyes ? '15' : '15.5'}
              fill="#FFFFFF"
              stroke="#E2AF94"
              strokeWidth="1.2"
            />
            <circle
              cx="99"
              cy="132"
              r="14.5"
              fill={`url(#irisL-${uid})`}
              stroke={eyeSpec.rim}
              strokeWidth="1.3"
            />
            <circle
              cx="99"
              cy="132"
              r="9.8"
              fill="none"
              stroke={eyeSpec.irisInner}
              strokeWidth="1.2"
              opacity={eyeSpec.isMamaEyes ? '0.77' : '0.72'}
            />
            <circle cx="99" cy="132" r="7.4" fill="#180E0A" />
            {/* Big sparkling baby catchlights */}
            <circle cx="104" cy="126.5" r="4.8" fill="#FFFFFF" />
            <circle cx="93.5" cy="137" r="2.2" fill="#FFFFFF" fillOpacity="0.92" />
            {/* Upper baby lash line */}
            <path
              d="M 77.5 130.5 C 82.5 114, 113.5 114, 118.5 130.5"
              fill="none"
              stroke={eyeSpec.isMamaEyes ? '#2B160E' : '#3E271C'}
              strokeWidth={eyeSpec.isMamaEyes ? '3.3' : isBoy ? '2.8' : '3.1'}
              strokeLinecap="round"
            />
            {appearance.eyelashTrait.parent === 'mama' ? (
              <path
                d="M 78 128.5 C 74 125.5, 71.8 122.2, 70.8 119.2 M 82 122.5 C 79 119.5, 77.8 116.5, 76.8 114.2 M 86.8 118.2 C 84.5 115.4, 83.5 112.8, 82.8 110.6"
                fill="none"
                stroke="#2B160E"
                strokeWidth="1.95"
                strokeLinecap="round"
              />
            ) : (
              <path
                d="M 77.5 129 L 71 123.8 M 81.5 123 L 76.2 117.2 M 86.5 118.8 L 82.5 112.8"
                fill="none"
                stroke="#362015"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
            )}
          </g>

          {/* Right Baby Eye */}
          <g>
            <path
              d="M 165 117.5 Q 182 109 200 116.5"
              fill="none"
              stroke={eyeSpec.isPapaEyes ? '#D49A7E' : '#DBA386'}
              strokeWidth={eyeSpec.isPapaEyes ? '1.35' : '1.2'}
              strokeLinecap="round"
              opacity={eyeSpec.isPapaEyes ? '0.68' : '0.6'}
            />
            <ellipse
              cx="182"
              cy="132"
              rx={eyeSpec.isMamaEyes ? '20' : '19.2'}
              ry={eyeSpec.isMamaEyes ? '15' : '15.5'}
              fill="#FFFFFF"
              stroke="#E2AF94"
              strokeWidth="1.2"
            />
            <circle
              cx="181"
              cy="132"
              r="14.5"
              fill={`url(#irisR-${uid})`}
              stroke={eyeSpec.rim}
              strokeWidth="1.3"
            />
            <circle
              cx="181"
              cy="132"
              r="9.8"
              fill="none"
              stroke={eyeSpec.irisInner}
              strokeWidth="1.2"
              opacity={eyeSpec.isMamaEyes ? '0.77' : '0.72'}
            />
            <circle cx="181" cy="132" r="7.4" fill="#180E0A" />
            <circle cx="186" cy="126.5" r="4.8" fill="#FFFFFF" />
            <circle cx="175.5" cy="137" r="2.2" fill="#FFFFFF" fillOpacity="0.92" />
            <path
              d="M 161.5 130.5 C 166.5 114, 197.5 114, 202.5 130.5"
              fill="none"
              stroke={eyeSpec.isMamaEyes ? '#2B160E' : '#3E271C'}
              strokeWidth={eyeSpec.isMamaEyes ? '3.3' : isBoy ? '2.8' : '3.1'}
              strokeLinecap="round"
            />
            {appearance.eyelashTrait.parent === 'mama' ? (
              <path
                d="M 202 128.5 C 206 125.5, 208.2 122.2, 209.2 119.2 M 198 122.5 C 201 119.5, 202.2 116.5, 203.2 114.2 M 193.2 118.2 C 195.5 115.4, 196.5 112.8, 197.2 110.6"
                fill="none"
                stroke="#2B160E"
                strokeWidth="1.95"
                strokeLinecap="round"
              />
            ) : (
              <path
                d="M 202.5 129 L 209 123.8 M 198.5 123 L 203.8 117.2 M 193.5 118.8 L 197.5 112.8"
                fill="none"
                stroke="#362015"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
            )}
          </g>

          {/* BABY NOSE: Cute Button Nose with Highlight (no bridge lines or extra arcs) */}
          {noseVariant === 'papa_sculpted' ? (
            <g data-testid="avatar-nose-papa">
              <path
                d="M 131.5 150.4 Q 140 155.1 148.5 150.4"
                fill="none"
                stroke="#CE8E72"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <ellipse cx="140" cy="148.5" rx="4" ry="2.2" fill="#FFFFFF" opacity="0.82" />
            </g>
          ) : noseVariant === 'mama_neat' ? (
            <g data-testid="avatar-nose-mama">
              <path
                d="M 133.5 151 Q 140 154.8 146.5 151"
                fill="none"
                stroke="#CE8E72"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <ellipse cx="140" cy="148.5" rx="3.8" ry="2.2" fill="#FFFFFF" opacity="0.82" />
            </g>
          ) : (
            <g data-testid="avatar-nose-button">
              <path
                d="M 133 151 Q 140 155 147 151"
                fill="none"
                stroke="#CE8E72"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <ellipse cx="140" cy="148.5" rx="3.9" ry="2.2" fill="#FFFFFF" opacity="0.82" />
            </g>
          )}

          {/* BABY SMILE: Sweet Open Baby Smile with Two Front Teeth */}
          {isBoy ? (
            smileVariant === 'papa_composed_confident' ? (
              <g data-testid="avatar-lips-papa">
                <path
                  d="M 120 164.5 Q 140 167.5 160 164.5 C 158.5 181, 121.5 181, 120 164.5 Z"
                  fill="#D65A70"
                />
                <path
                  d="M 128 173.8 Q 140 168.2 152 173.8 C 149 179.8, 131 179.8, 128 173.8 Z"
                  fill="#FF9AB0"
                />
                <rect x="134" y="165" width="12" height="4.5" rx="2" fill="#FFFFFF" />
                <line x1="140" y1="165" x2="140" y2="169.5" stroke="#F3D6DC" strokeWidth="0.9" />
                <path
                  d="M 119 164 Q 140 167.2 161 164"
                  fill="none"
                  stroke="#B2465C"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </g>
            ) : (
              <g data-testid="avatar-lips-mama">
                <path
                  d="M 120.5 164.2 Q 140 167.2 159.5 164.2 C 158 181.2, 122 181.2, 120.5 164.2 Z"
                  fill="#E05A76"
                />
                <path
                  d="M 128 174 Q 140 168 152 174 C 149 180.2, 131 180.2, 128 174 Z"
                  fill="#FFA0B6"
                />
                <rect x="134" y="165" width="12" height="4.5" rx="2" fill="#FFFFFF" />
                <line x1="140" y1="165" x2="140" y2="169.5" stroke="#F3D6DC" strokeWidth="0.9" />
                <path
                  d="M 119 163.8 Q 140 167 161 163.8"
                  fill="none"
                  stroke="#B8435E"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </g>
            )
          ) : smileVariant === 'papa_feminine_rosy' ? (
            <g data-testid="avatar-lips-papa-girl">
              <path
                d="M 120.5 164.2 Q 140 167.5 159.5 164.2 C 158 181.2, 122 181.2, 120.5 164.2 Z"
                fill="#DE5C78"
              />
              <path
                d="M 128 173.8 Q 140 168.2 152 173.8 C 149 180, 131 180, 128 173.8 Z"
                fill="#FFA0B6"
              />
              <rect x="134" y="165" width="12" height="4.5" rx="2" fill="#FFFFFF" />
              <line x1="140" y1="165" x2="140" y2="169.5" stroke="#F3D6DC" strokeWidth="0.9" />
              <path
                d="M 119 163.8 Q 140 167 161 163.8"
                fill="none"
                stroke="#B84562"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </g>
          ) : (
            <g data-testid="avatar-lips-mama">
              <path
                d="M 120.5 164.2 Q 140 167.2 159.5 164.2 C 158 181.2, 122 181.2, 120.5 164.2 Z"
                fill="#E35B7A"
              />
              <path
                d="M 128 174 Q 140 168 152 174 C 149 180.2, 131 180.2, 128 174 Z"
                fill="#FFA3B9"
              />
              <rect x="134" y="165" width="12" height="4.5" rx="2" fill="#FFFFFF" />
              <line x1="140" y1="165" x2="140" y2="169.5" stroke="#F3D6DC" strokeWidth="0.9" />
              <path
                d="M 119 163.8 Q 140 167 161 163.8"
                fill="none"
                stroke="#BA4260"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Gentle, tiny baby beauty mark inherited from Mom (chin) or Dad (rosy cheek) */}
          {appearance.beautyMarkPlacement === 'mama_chin' ? (
            <g
              data-testid="avatar-infant-beauty-mark"
              data-placement="mama_chin"
              transform="translate(152, 182.5) rotate(-8)"
            >
              <ellipse cx="0" cy="0" rx="1.25" ry="1.05" fill="#F0B89E" opacity="0.42" />
              <ellipse cx="0" cy="0" rx="0.82" ry="0.68" fill="#C4856A" opacity="0.7" />
              <ellipse cx="-0.18" cy="-0.18" rx="0.3" ry="0.24" fill="#E3AA90" opacity="0.5" />
            </g>
          ) : (
            <g
              data-testid="avatar-infant-beauty-mark"
              data-placement="papa_cheek"
              transform="translate(196, 159.5) rotate(10)"
            >
              <ellipse cx="0" cy="0" rx="1.25" ry="1.05" fill="#F0B89E" opacity="0.42" />
              <ellipse cx="0" cy="0" rx="0.82" ry="0.68" fill="#C4856A" opacity="0.7" />
              <ellipse cx="-0.18" cy="-0.18" rx="0.3" ry="0.24" fill="#E3AA90" opacity="0.5" />
            </g>
          )}
        </svg>
      </div>

      {/* Compact Emoji-Only 3+3 Parent Trait Stickers right beneath the baby portrait */}
      {showParentBadges && (
        <div
          data-testid="avatar-parent-traits-summary"
          className="flex flex-wrap items-center justify-center gap-2"
        >
          <div className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#FFF0F6] border border-[#F497B6]">
            <span className="text-[10px] font-extrabold text-[#AD3967] pr-0.5">♛</span>
            <ParentTraitSticker kind="eye_mama" />
            <ParentTraitSticker kind="brow_mama" />
            <ParentTraitSticker kind="smile_mama" />
          </div>
          <div className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#EBF7FF] border border-[#7CC6F2]">
            <span className="text-[10px] font-extrabold text-[#1E6091] pr-0.5">★</span>
            <ParentTraitSticker kind="eye_papa" />
            <ParentTraitSticker kind="brow_papa" />
            <ParentTraitSticker kind="nose_papa" />
          </div>
        </div>
      )}
    </div>
  );
};

export type TraitStickerKind =
  | 'eye_mama'
  | 'eye_papa'
  | 'eye_both'
  | 'hair_mama'
  | 'hair_papa'
  | 'hair_both'
  | 'nose_mama'
  | 'nose_papa'
  | 'nose_both'
  | 'resemblance_mama'
  | 'resemblance_papa'
  | 'resemblance_both'
  | 'smile_mama'
  | 'smile_papa'
  | 'smile_both'
  | 'brow_mama'
  | 'brow_papa'
  | 'lashes';

export const ParentTraitSticker: React.FC<{ kind: TraitStickerKind }> = ({ kind }) => {
  return (
    <span
      data-testid={`trait-sticker-${kind}`}
      className="w-10 h-10 rounded-2xl bg-white border-2 border-white shadow-xs shrink-0 inline-flex items-center justify-center overflow-hidden"
      aria-hidden="true"
    >
      <svg viewBox="0 0 44 44" className="w-9 h-9">
        {/* MAMA TRAIT 1: Карие миндалевидные глаза */}
        {kind === 'eye_mama' && (
          <g>
            <path
              d="M 8 15 Q 22 9 36 15"
              fill="none"
              stroke="#C99274"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              d="M 6 24 C 12 14, 32 14, 38 24 C 32 33, 12 33, 6 24 Z"
              fill="#FFFFFF"
              stroke="#2B1408"
              strokeWidth="2"
            />
            <circle cx="22" cy="24" r="7.5" fill="#5A2D14" stroke="#2B1408" strokeWidth="1.4" />
            <circle cx="22" cy="24" r="3.4" fill="#120A06" />
            <circle cx="24.8" cy="21.4" r="2.2" fill="#FFFFFF" />
            <circle cx="19.5" cy="26.2" r="1.1" fill="#FFE082" />
          </g>
        )}

        {/* PAPA TRAIT 1: Глубокие серо-зелёные глаза со складкой века */}
        {kind === 'eye_papa' && (
          <g>
            <path
              d="M 7 15 Q 22 10 37 15"
              fill="none"
              stroke="#B58368"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M 6 24 C 12 15, 32 15, 38 24 C 32 33, 12 33, 6 24 Z"
              fill="#FFFFFF"
              stroke="#172822"
              strokeWidth="2"
            />
            <circle cx="22" cy="24" r="7.5" fill="#3E6656" stroke="#233B32" strokeWidth="1.4" />
            <circle cx="22" cy="24" r="3.4" fill="#0F172A" />
            <circle cx="24.8" cy="21.4" r="2.2" fill="#FFFFFF" />
            <circle cx="19.5" cy="26.2" r="1.1" fill="#A7F3D0" />
          </g>
        )}

        {kind === 'eye_both' && (
          <g>
            <ellipse cx="13" cy="24" rx="8" ry="6" fill="#FFFFFF" stroke="#2B1408" strokeWidth="1.6" />
            <circle cx="13" cy="24" r="4.2" fill="#5A2D14" />
            <circle cx="14.2" cy="22.6" r="1.3" fill="#FFFFFF" />
            <ellipse cx="31" cy="24" rx="8" ry="6" fill="#FFFFFF" stroke="#233B32" strokeWidth="1.6" />
            <circle cx="31" cy="24" r="4.2" fill="#3E6656" />
            <circle cx="32.2" cy="22.6" r="1.3" fill="#FFFFFF" />
          </g>
        )}

        {/* MAMA TRAIT 2: Соболиные брови дугой и прямой пробор */}
        {(kind === 'brow_mama' || kind === 'hair_mama') && (
          <g>
            <path
              d="M 6 22 C 6 10, 14 5, 22 6 C 30 5, 38 10, 38 22 C 33 14, 27 11, 22 11 C 17 11, 11 14, 6 22 Z"
              fill="#221512"
            />
            <line x1="22" y1="6" x2="22" y2="12" stroke="#F5C9AE" strokeWidth="1.8" />
            <path
              d="M 7 29 Q 14 22 20 27"
              fill="none"
              stroke="#221410"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M 24 27 Q 30 22 37 29"
              fill="none"
              stroke="#221410"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* PAPA TRAIT 2: Короткая прямая стрижка и широкие прямые брови */}
        {(kind === 'brow_papa' || kind === 'hair_papa') && (
          <g>
            <path
              d="M 7 21 C 7 10, 14 6, 22 6 C 30 6, 37 10, 37 21 C 33 15, 28 13, 22 13 C 16 13, 11 15, 7 21 Z"
              fill="#2A201B"
            />
            <path
              d="M 7 28 L 19 27"
              fill="none"
              stroke="#33231C"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            <path
              d="M 25 27 L 37 28"
              fill="none"
              stroke="#33231C"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
          </g>
        )}

        {kind === 'hair_both' && (
          <g>
            <circle cx="22" cy="25" r="11" fill="#FDE2C8" />
            <path
              d="M 10 22 C 10 13, 15 9, 22 9 C 29 9, 34 13, 34 22 C 30 16, 26 14, 22 14 C 18 14, 14 16, 10 22 Z"
              fill="#2A1C16"
            />
            <line x1="22" y1="9" x2="22" y2="14" stroke="#F5C9AE" strokeWidth="1.4" />
          </g>
        )}

        {/* MAMA TRAIT 3: Нежные пухлые губки и мягкая улыбка */}
        {(kind === 'smile_mama' || kind === 'resemblance_mama' || kind === 'nose_mama') && (
          <g>
            <circle cx="22" cy="22" r="16" fill="#FFF0F6" stroke="#F497B6" strokeWidth="1.4" />
            <path
              d="M 10 23 C 15 17, 19 18, 22 20 C 25 18, 29 17, 34 23 C 29 32, 15 32, 10 23 Z"
              fill="#E57C90"
            />
            <path
              d="M 9 23 Q 22 28 35 23"
              fill="none"
              stroke="#A63E56"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <ellipse cx="22" cy="26.5" rx="5.5" ry="1.5" fill="#FFEBF0" opacity="0.75" />
          </g>
        )}

        {/* PAPA TRAIT 3: Чёткий скульптурный носик (без дуг снизу) */}
        {(kind === 'nose_papa' || kind === 'resemblance_papa' || kind === 'smile_papa') && (
          <g data-testid="papa-nose-only-sticker">
            <circle cx="22" cy="22" r="16" fill="#EBF8FF" stroke="#7CC6F2" strokeWidth="1.4" />
            <path
              d="M 19 13 L 18 22.5 M 25 13 L 26 22.5"
              stroke="#C98A6B"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M 14.5 23.5 C 14.5 27, 18 28.5, 22 28.5 C 26 28.5, 29.5 27, 29.5 23.5"
              fill="#F7CBB0"
              stroke="#B57657"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>
        )}

        {(kind === 'resemblance_both' || kind === 'smile_both' || kind === 'nose_both' || kind === 'lashes') && (
          <g>
            <circle cx="22" cy="22" r="15" fill="#FFFBEB" stroke="#FCD34D" strokeWidth="1.5" />
            <circle cx="16" cy="19" r="2.2" fill="#5A2D14" />
            <circle cx="28" cy="19" r="2.2" fill="#3E6656" />
            <path d="M 14 25 Q 22 33 30 25 Z" fill="#E57C90" />
          </g>
        )}
      </svg>
    </span>
  );
};

