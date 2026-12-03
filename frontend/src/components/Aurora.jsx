import React, { useEffect, useRef, useState } from 'react';

const VERTEX_SHADER = `#version 300 es
in vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform float uTime;
uniform vec2 uResolution;
uniform vec3 uColor0;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform float uAmplitude;
uniform float uBlend;
uniform float uHeight;
uniform float uGlow;
uniform float uScale;
uniform float uBrightness;
uniform float uLayers;
uniform float uDirectionTop;
uniform float uOpacity;
uniform float uLightMode;

out vec4 fragColor;

vec3 permute(vec3 x) {
  return mod(((x * 34.0) + 1.0) * x, 289.0);
}

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                      -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

vec3 colorRamp(float t) {
  float x = clamp(t, 0.0, 1.0);
  if (x < 0.5) {
    return mix(uColor0, uColor1, x * 2.0);
  }
  return mix(uColor1, uColor2, (x - 0.5) * 2.0);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution.xy;
  float yCoord = uDirectionTop > 0.5 ? (1.0 - uv.y) : uv.y;

  float totalAlpha = 0.0;
  vec3 totalColor = vec3(0.0);
  int layerCount = int(clamp(uLayers, 1.0, 3.0));

  for (int i = 0; i < 3; i++) {
    if (i >= layerCount) break;
    float fi = float(i);
    float offset = fi * 1.7;
    float n = snoise(vec2(uv.x * 2.0 * uScale + uTime * 0.12 + offset, uTime * 0.18 - offset));
    float wave = exp(n * uAmplitude) * uHeight;
    float dist = yCoord - wave * 0.55;
    float softBlend = max(uBlend, 0.15);
    float band = smoothstep(softBlend, -softBlend * 0.5, dist);
    float glowBand = exp(-abs(dist) * (4.0 - min(uGlow, 0.9) * 2.5)) * uGlow;
    float intensity = clamp(band + glowBand, 0.0, 1.0);

    vec3 rampColor = colorRamp(clamp(uv.x + n * 0.15, 0.0, 1.0));
    totalColor += rampColor * intensity;
    totalAlpha += intensity * (1.0 / float(layerCount));
  }

  float edgeFade = smoothstep(1.0, 0.05, yCoord / max(uHeight + uBlend * 0.6, 0.25));
  float alpha = clamp(totalAlpha * edgeFade * uOpacity, 0.0, 1.0);
  vec3 finalRgb = totalColor * uBrightness;
  if (uLightMode > 0.5) {
    finalRgb = mix(finalRgb, vec3(0.95, 0.97, 1.0), 0.12);
  }
  fragColor = vec4(finalRgb * alpha, alpha);
}
`;

function hexToRgbTuple(hex) {
  const clean = String(hex || '#4F46E5').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0.31, 0.27, 0.9];
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export default function Aurora({
  colorStops = ['#4F46E5', '#2563EB', '#7C3AED'],
  amplitude = 0.8,
  blend = 0.65,
  height = 0.35,
  speed = 0.25,
  glow = 0.35,
  scale = 1,
  brightness = 0.75,
  layers = 1,
  direction = 'top',
  opacity = 0.3,
  lightMode = false,
  dpr = 1,
  className = ''
}) {
  const containerRef = useRef(null);
  const [useFallback, setUseFallback] = useState(false);

  const propsRef = useRef({
    colorStops,
    amplitude,
    blend,
    height,
    speed,
    glow,
    scale,
    brightness,
    layers,
    direction,
    opacity,
    lightMode,
    dpr
  });

  propsRef.current = {
    colorStops,
    amplitude,
    blend,
    height,
    speed,
    glow,
    scale,
    brightness,
    layers,
    direction,
    opacity,
    lightMode,
    dpr
  };

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mediaQuery.matches) {
      setUseFallback(true);
    }
    const handleMotionChange = (e) => {
      setUseFallback(e.matches);
    };
    mediaQuery.addEventListener('change', handleMotionChange);
    return () => mediaQuery.removeEventListener('change', handleMotionChange);
  }, []);

  useEffect(() => {
    if (useFallback) return undefined;
    const container = containerRef.current;
    if (!container) return undefined;

    const canvas = document.createElement('canvas');
    canvas.className = 'aurora-canvas';
    canvas.setAttribute('aria-hidden', 'true');

    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      powerPreference: 'low-power'
    });

    if (!gl) {
      setUseFallback(true);
      return undefined;
    }

    const vert = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vert || !frag) {
      if (vert) gl.deleteShader(vert);
      if (frag) gl.deleteShader(frag);
      setUseFallback(true);
      return undefined;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      setUseFallback(true);
      return undefined;
    }

    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      setUseFallback(true);
      return undefined;
    }

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uniforms = {
      uTime: gl.getUniformLocation(program, 'uTime'),
      uResolution: gl.getUniformLocation(program, 'uResolution'),
      uColor0: gl.getUniformLocation(program, 'uColor0'),
      uColor1: gl.getUniformLocation(program, 'uColor1'),
      uColor2: gl.getUniformLocation(program, 'uColor2'),
      uAmplitude: gl.getUniformLocation(program, 'uAmplitude'),
      uBlend: gl.getUniformLocation(program, 'uBlend'),
      uHeight: gl.getUniformLocation(program, 'uHeight'),
      uGlow: gl.getUniformLocation(program, 'uGlow'),
      uScale: gl.getUniformLocation(program, 'uScale'),
      uBrightness: gl.getUniformLocation(program, 'uBrightness'),
      uLayers: gl.getUniformLocation(program, 'uLayers'),
      uDirectionTop: gl.getUniformLocation(program, 'uDirectionTop'),
      uOpacity: gl.getUniformLocation(program, 'uOpacity'),
      uLightMode: gl.getUniformLocation(program, 'uLightMode')
    };

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    container.appendChild(canvas);

    const resize = () => {
      const effectiveDpr = Math.min(Math.max(propsRef.current.dpr || 1, 0.5), 1);
      const width = Math.max(container.clientWidth, 1);
      const heightPx = Math.max(container.clientHeight, 1);
      canvas.width = Math.floor(width * effectiveDpr);
      canvas.height = Math.floor(heightPx * effectiveDpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    resize();
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (resizeObserver) {
      resizeObserver.observe(container);
    } else {
      window.addEventListener('resize', resize);
    }

    let rafId = 0;
    let lastTimestamp = performance.now();
    let elapsed = 0;

    const renderFrame = (now) => {
      const delta = Math.min((now - lastTimestamp) / 1000, 0.1);
      lastTimestamp = now;

      const p = propsRef.current;
      elapsed += delta * (p.speed || 0.25);

      const c0 = hexToRgbTuple(p.colorStops?.[0]);
      const c1 = hexToRgbTuple(p.colorStops?.[1] || p.colorStops?.[0]);
      const c2 = hexToRgbTuple(p.colorStops?.[2] || p.colorStops?.[1] || p.colorStops?.[0]);

      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindVertexArray(vao);

      gl.uniform1f(uniforms.uTime, elapsed);
      gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
      gl.uniform3f(uniforms.uColor0, c0[0], c0[1], c0[2]);
      gl.uniform3f(uniforms.uColor1, c1[0], c1[1], c1[2]);
      gl.uniform3f(uniforms.uColor2, c2[0], c2[1], c2[2]);
      gl.uniform1f(uniforms.uAmplitude, p.amplitude);
      gl.uniform1f(uniforms.uBlend, p.blend);
      gl.uniform1f(uniforms.uHeight, p.height);
      gl.uniform1f(uniforms.uGlow, p.glow);
      gl.uniform1f(uniforms.uScale, p.scale);
      gl.uniform1f(uniforms.uBrightness, p.brightness);
      gl.uniform1f(uniforms.uLayers, p.layers);
      gl.uniform1f(uniforms.uDirectionTop, p.direction === 'top' ? 1.0 : 0.0);
      gl.uniform1f(uniforms.uOpacity, p.opacity);
      gl.uniform1f(uniforms.uLightMode, p.lightMode ? 1.0 : 0.0);

      gl.drawArrays(gl.TRIANGLES, 0, 3);

      if (!document.hidden) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        lastTimestamp = performance.now();
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const handleContextLost = (e) => {
      e.preventDefault();
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      setUseFallback(true);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    canvas.addEventListener('webglcontextlost', handleContextLost);

    if (!document.hidden) {
      rafId = requestAnimationFrame(renderFrame);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      if (resizeObserver) {
        resizeObserver.disconnect();
      } else {
        window.removeEventListener('resize', resize);
      }
      gl.deleteBuffer(vbo);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, [useFallback]);

  if (useFallback) {
    return (
      <div
        className={`aurora-container aurora-fallback ${lightMode ? 'aurora-fallback-light' : 'aurora-fallback-dark'} ${className}`.trim()}
        aria-hidden="true"
      />
    );
  }

  return <div ref={containerRef} className={`aurora-container ${className}`.trim()} aria-hidden="true" />;
}
