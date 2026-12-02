import React from "react";

interface ZaiLogoProps {
  size?: number;
  title?: string;
}

export const ZaiLogo: React.FC<ZaiLogoProps> = ({ size = 34, title = "Zai" }) => {
  const radius = Math.round(size * 0.28);

  return (
    <div
      title={title}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        background: "linear-gradient(135deg, #A78BFA 0%, #8B5CF6 52%, #6D28D9 100%)",
        boxShadow: "0 6px 18px rgba(139, 92, 246, 0.42), inset 0 1px 1px rgba(255, 255, 255, 0.32)",
        border: "1px solid rgba(255, 255, 255, 0.2)",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        position: "relative",
        overflow: "hidden",
      }}
    >
      <svg
        width={Math.round(size * 0.62)}
        height={Math.round(size * 0.62)}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M12 11H52C54.6 11 56.1 14 54.5 16.1L25.4 51H52C53.7 51 55 52.3 55 54V55C55 56.7 53.7 58 52 58H12C9.4 58 7.9 55 9.5 52.9L38.6 18H12C10.3 18 9 16.7 9 15V14C9 12.3 10.3 11 12 11Z"
          fill="#FFFFFF"
        />
      </svg>
    </div>
  );
};
