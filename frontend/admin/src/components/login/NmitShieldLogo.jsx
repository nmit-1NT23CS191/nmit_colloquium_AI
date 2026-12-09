import React from 'react';

export default function NmitShieldLogo({ className = 'w-9 h-9' }) {
  return (
    <svg
      viewBox="0 0 40 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M20 2.5L5 8.5V21C5 30.8 11.4 39.2 20 41.8C28.6 39.2 35 30.8 35 21V8.5L20 2.5Z"
        stroke="white"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <path
        d="M14 29.5V14.5L26 29.5V14.5"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
