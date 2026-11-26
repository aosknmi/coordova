import React from 'react';

interface CoordovaLogoProps {
  className?: string;
  inverted?: boolean;
}

export const CoordovaLogo: React.FC<CoordovaLogoProps> = ({
  className = 'w-8 h-8',
  inverted = false,
}) => {
  const frameColor = inverted ? '#FFFFFF' : '#102B46';
  const accentColor = '#20B89A';

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="32"
        height="32"
        rx="8"
        stroke={frameColor}
        strokeWidth="2"
        strokeOpacity={inverted ? '0.28' : '0.18'}
      />
      <circle cx="18" cy="18" r="9.5" stroke={frameColor} strokeWidth="1.75" />
      <path d="M18 5.5V11.5M18 24.5V30.5M5.5 18H11.5M24.5 18H30.5" stroke={frameColor} strokeWidth="1.75" strokeLinecap="round" />
      <path d="M18 11.5L22 20.5L18 18.5L14 20.5L18 11.5Z" fill={accentColor} />
    </svg>
  );
};
