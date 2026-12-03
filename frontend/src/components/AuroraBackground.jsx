import React from 'react';
import Aurora from './Aurora';

const TASKFLOW_AURORA_STOPS = ['#5227FF', '#2563EB', '#7C3AED'];

export default function AuroraBackground({ darkMode = false }) {
  return (
    <div className="aurora-bg-layer" aria-hidden="true">
      <Aurora
        colorStops={TASKFLOW_AURORA_STOPS}
        amplitude={1}
        blend={0.5}
        height={0.45}
        speed={1}
        glow={0.6}
        scale={1}
        brightness={1}
        layers={1}
        direction="top"
        opacity={1}
        mouseInteraction={true}
        intro={true}
        lightMode={!darkMode}
        dpr={1}
      />
    </div>
  );
}
