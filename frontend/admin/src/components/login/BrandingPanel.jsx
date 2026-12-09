import React from 'react';
import CampusBackground from './CampusBackground';
import FeatureHighlights from './FeatureHighlights';
import NmitShieldLogo from './NmitShieldLogo';

export default function BrandingPanel() {
  return (
    <CampusBackground>
      {/* Top Institution Identity */}
      <div>
        <div className="flex items-center gap-3.5">
          <NmitShieldLogo className="w-11 h-11 shrink-0 drop-shadow" />
          <div>
            <p className="text-[22px] font-extrabold tracking-tight text-white leading-none">
              NMIT
            </p>
            <p className="text-xs font-medium text-purple-100/95 mt-1 leading-snug">
              Nitte Meenakshi Institute
              <br />
              of Technology
            </p>
          </div>
        </div>

        {/* Subtle Horizontal Divider */}
        <div className="mt-5 h-px w-full max-w-[440px] bg-gradient-to-r from-white/30 via-white/15 to-transparent" />

        {/* Main Heading & Tagline */}
        <div className="mt-7">
          <h1 className="text-3xl sm:text-[34px] font-extrabold tracking-tight text-white leading-tight drop-shadow-sm">
            NMIT{' '}
            <span className="bg-gradient-to-r from-[#DFD5FF] via-[#C3AEFF] to-[#A485FF] bg-clip-text text-transparent">
              Colloquium AI
            </span>
          </h1>
          <p className="text-[15px] sm:text-[17px] font-medium text-white/95 mt-1.5">
            Your Campus Events, All in One Place.
          </p>
          <div className="mt-3 flex items-center gap-2.5">
            <span className="w-6 h-[2.5px] rounded-full bg-gradient-to-r from-[#A78BFA] to-[#7138E8]" />
            <p className="text-xs sm:text-[13px] font-medium text-purple-100/90 tracking-wide">
              Discover. Participate. Stay Updated.
            </p>
          </div>
        </div>
      </div>

      {/* Bottom-Left Glass Feature Highlights */}
      <div className="pt-6">
        <FeatureHighlights />
      </div>
    </CampusBackground>
  );
}
