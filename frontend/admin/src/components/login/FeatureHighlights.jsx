import React from 'react';
import { Bot, Zap, ShieldCheck } from 'lucide-react';

const HIGHLIGHTS = [
  { icon: Bot, label: 'Upcoming\nEvents' },
  { icon: Zap, label: 'Easy\nRegistration' },
  { icon: ShieldCheck, label: 'Event\nUpdates' },
];

export default function FeatureHighlights() {
  return (
    <div className="w-full max-w-[390px] rounded-2xl bg-[#161428]/65 backdrop-blur-md border border-white/20 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.45)] overflow-hidden">
      <div className="grid grid-cols-3 divide-x divide-white/20">
        {HIGHLIGHTS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="flex flex-col items-center justify-center text-center px-3 py-3 gap-1.5 hover:bg-white/5 transition-colors"
            >
              <Icon className="w-[18px] h-[18px] text-white shrink-0" strokeWidth={2} />
              <span className="text-[11px] font-medium text-white/95 leading-tight whitespace-pre-line">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
