import React from 'react';
import campusBanner from '../../assets/campus-banner.jpg';

export default function CampusBackground({ children }) {
  return (
    <div
      className="relative w-full h-full min-h-[440px] lg:min-h-[545px] flex flex-col justify-between p-7 sm:p-9 lg:p-10 text-white overflow-hidden"
      style={{
        backgroundImage: `url(${campusBanner})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center 78%',
      }}
    >
      {/* Top-left deep purple/indigo overlay transitioning into crisp royal-blue sky and clear white building */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(142deg, rgba(22, 8, 72, 0.94) 0%, rgba(30, 18, 102, 0.84) 34%, rgba(28, 52, 162, 0.42) 60%, rgba(22, 42, 130, 0.08) 100%)',
        }}
      />
      <div
        className="absolute inset-x-0 top-0 h-56 pointer-events-none"
        style={{
          background:
            'linear-gradient(to bottom, rgba(20, 8, 68, 0.72) 0%, rgba(26, 20, 96, 0.25) 60%, rgba(26, 20, 96, 0) 100%)',
        }}
      />

      <div className="relative z-10 flex flex-col justify-between h-full gap-8">{children}</div>
    </div>
  );
}
