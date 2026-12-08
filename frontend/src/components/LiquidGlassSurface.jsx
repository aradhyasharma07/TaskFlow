import React, { useEffect, useRef, useState } from 'react';

const DEFAULT_DARK_TINT = 'rgba(15, 23, 42, 0.70)';
const DEFAULT_LIGHT_TINT = 'rgba(255, 255, 255, 0.74)';

function getLiquidGlassTint(darkMode, darkTint = DEFAULT_DARK_TINT, lightTint = DEFAULT_LIGHT_TINT) {
  return darkMode ? darkTint : lightTint;
}

function detectRendererEngine(lens) {
  const renderer = lens?.renderer;
  const backend = renderer?.backend;
  if (!renderer || !backend) return 'css-fallback';
  if (typeof backend.device !== 'undefined' || backend.constructor?.name?.toLowerCase().includes('webgpu')) {
    return 'webgpu';
  }
  const gl = backend.gl;
  if (gl) {
    if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
      return 'webgl2';
    }
    return 'webgl';
  }
  return 'gpu';
}

export default function LiquidGlassSurface({
  enabled = true,
  darkMode = false,
  darkTint = DEFAULT_DARK_TINT,
  lightTint = DEFAULT_LIGHT_TINT,
  refraction = 0.035,
  aberration = 0.008,
  bevelDepth = 0.15,
  bevelWidth = 0.12,
  frost = 7,
  snapshotSelector = '.auth-panel-bg',
  dynamicSelector = '.grainient-canvas',
  targetClassName = 'login-liquidgl-lens',
  onStatusChange
}) {
  const lensRef = useRef(null);
  const darkModeRef = useRef(darkMode);
  darkModeRef.current = darkMode;
  const darkTintRef = useRef(darkTint);
  darkTintRef.current = darkTint;
  const lightTintRef = useRef(lightTint);
  lightTintRef.current = lightTint;

  const [engine, setEngine] = useState('initializing');
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setEngine('disabled');
      setActive(false);
      return undefined;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setEngine('css-fallback-reduced-motion');
      setActive(false);
      onStatusChange?.({ active: false, engine: 'css-fallback-reduced-motion' });
      return undefined;
    }

    let cancelled = false;
    let initTimer = 0;

    const initLiquidGL = async () => {
      try {
        const mod = await import('liquid-gl');
        const liquidGL = mod.default || mod;
        if (cancelled || typeof liquidGL !== 'function') return;

        // Wait one frame so Grainient canvas and layout geometry are painted
        initTimer = requestAnimationFrame(() => {
          if (cancelled) return;
          const targetEl = document.querySelector(`.${targetClassName}`);
          if (!targetEl) return;

          const lens = liquidGL({
            engine: 'auto',
            snapshot: snapshotSelector,
            target: `.${targetClassName}`,
            content: false,
            resolution: 1,
            refraction,
            aberration,
            bevelDepth,
            bevelWidth,
            frost,
            shadow: true,
            specular: true,
            reveal: 'fade',
            tilt: false,
            draggable: false,
            interaction: 'none',
            magnify: 1,
            tint: getLiquidGlassTint(darkModeRef.current, darkTintRef.current, lightTintRef.current),
            helper: false,
            on: {
              init(instance) {
                if (cancelled) return;
                const detected = detectRendererEngine(instance);
                setEngine(detected);
                const isGpu = detected === 'webgpu' || detected === 'webgl2' || detected === 'webgl' || detected === 'gpu';
                setActive(isGpu);
                onStatusChange?.({ active: isGpu, engine: detected });
              }
            }
          });

          if (cancelled) {
            lens?.destroy?.();
            return;
          }

          lensRef.current = lens;

          if (lens && !lens.renderer) {
            setEngine('css-fallback');
            setActive(false);
            onStatusChange?.({ active: false, engine: 'css-fallback' });
            return;
          }

          if (dynamicSelector && typeof liquidGL.registerDynamic === 'function') {
            try {
              liquidGL.registerDynamic(dynamicSelector);
            } catch {
              // Ignore dynamic registration issues cleanly
            }
          }
        });
      } catch {
        if (!cancelled) {
          setEngine('css-fallback');
          setActive(false);
          onStatusChange?.({ active: false, engine: 'css-fallback' });
        }
      }
    };

    initLiquidGL();

    return () => {
      cancelled = true;
      if (initTimer) cancelAnimationFrame(initTimer);
      if (lensRef.current) {
        try {
          lensRef.current.destroy?.();
        } catch {
          // Ignore cleanup errors
        }
        lensRef.current = null;
      }
      setActive(false);
    };
  }, [enabled, snapshotSelector, dynamicSelector, targetClassName]);

  useEffect(() => {
    const lens = lensRef.current;
    if (lens && typeof lens.setTint === 'function') {
      lens.setTint(getLiquidGlassTint(darkMode, darkTint, lightTint));
    }
  }, [darkMode, darkTint, lightTint]);

  if (!enabled) return null;

  return (
    <div
      className={targetClassName}
      data-liquidgl-engine={engine}
      data-liquidgl-active={active ? 'true' : 'false'}
      aria-hidden="true"
    />
  );
}
