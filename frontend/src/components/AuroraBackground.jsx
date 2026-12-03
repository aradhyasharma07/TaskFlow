import React from 'react';
import Aurora from './Aurora';

const TASKFLOW_AURORA_STOPS = ['#4F46E5', '#2563EB', '#7C3AED'];

export default function AuroraBackground({ darkMode = false }) {
  return (
    <div className="aurora-bg-layer" aria-hidden="true">
      <Aurora
        colorStops={TASKFLOW_AURORA_STOPS}
        amplitude={0.8}
        blend={0.65}
        height={0.35}
        speed={0.25}
        glow={0.35}
        scale={1}
        brightness={darkMode ? 0.75 : 0.65}
        layers={1}
        direction="top"
        opacity={darkMode ? 0.28 : 0.14}
        lightMode={!darkMode}
        dpr={1}
      />
    </div>
  );
}
