import { memo, useEffect, useRef } from "react";
import fragment from "./water.frag?raw";

function surface(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl", {
    antialias: false,
    depth: false,
    alpha: false,
    powerPreference: "low-power",
  });
  if (!gl) return;
  const program = gl.createProgram();
  if (!program) return;
  for (const [type, src] of [
    [
      gl.VERTEX_SHADER,
      "attribute vec2 point;void main(){gl_Position=vec4(point,0.,1.);}",
    ],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const point = gl.getAttribLocation(program, "point");
  gl.enableVertexAttribArray(point);
  gl.vertexAttribPointer(point, 2, gl.FLOAT, false, 0, 0);
  const loc = (name: string) => gl.getUniformLocation(program, name);
  const time = loc("time"),
    pointer = loc("pointer"),
    size = loc("size"),
    strength = loc("influence"),
    drop = loc("drop");
  return {
    paint(
      t: number,
      x: number,
      y: number,
      weight: number,
      dx: number,
      dy: number,
      age: number,
    ) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(size, canvas.width, canvas.height);
      gl.uniform1f(time, t);
      gl.uniform2f(pointer, x, y);
      gl.uniform1f(strength, weight);
      gl.uniform3f(drop, dx, dy, age);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

// Only client coordinates within the editor affect the water. No input state
// crosses the native bridge or rerenders React for a pointer move.
export const Water = memo(function Water({
  reduced,
  contrast,
}: {
  reduced: boolean;
  contrast: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || reduced || contrast) return;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let gpu: ReturnType<typeof surface>;
    let attempted = false,
      frame = 0,
      last = 0,
      t = 0,
      x = 0.8,
      y = 0.36,
      tx = x,
      ty = y,
      weight = 0,
      lastMove = -Infinity,
      dx = 0,
      dy = 0,
      age = 3;
    function paint(now: number) {
      if (!canvas || !gpu) return;
      frame = requestAnimationFrame(paint);
      if (last && now - last < (now - lastMove < 1600 || age < 1.6 ? 32 : 80))
        return;
      const dt = last ? Math.min(0.1, (now - last) * 0.001) : 0;
      last = now;
      t += dt;
      age += dt;
      const f = 1 - Math.exp(-dt * 7);
      x += (tx - x) * f;
      y += (ty - y) * f;
      weight += ((now - lastMove < 1600 ? 1 : 0) - weight) * f;
      const ratio = Math.min(1, 1050 / innerWidth, 720 / innerHeight);
      const w = Math.max(1, Math.round(innerWidth * ratio)),
        h = Math.max(1, Math.round(innerHeight * ratio));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gpu.paint(t, x, y, weight, dx, dy, age);
    }
    function resume() {
      if (!canvas) return;
      cancelAnimationFrame(frame);
      last = 0;
      if (media.matches || document.hidden || !document.hasFocus()) {
        canvas.dataset.running = "false";
        if (media.matches) canvas.style.opacity = "0";
        return;
      }
      if (!attempted) {
        gpu = surface(canvas);
        attempted = true;
      }
      canvas.style.opacity = gpu ? "1" : "0";
      canvas.dataset.running = String(!!gpu);
      if (gpu) frame = requestAnimationFrame(paint);
    }
    function move(e: PointerEvent) {
      tx = e.clientX / innerWidth;
      ty = e.clientY / innerHeight;
      lastMove = performance.now();
    }
    function click(e: PointerEvent) {
      move(e);
      dx = tx;
      dy = ty;
      age = 0;
    }
    function leave() {
      lastMove = -Infinity;
    }
    function lost(e: Event) {
      e.preventDefault();
      cancelAnimationFrame(frame);
      gpu = undefined;
      attempted = false;
      if (canvas) {
        canvas.style.opacity = "0";
        canvas.dataset.running = "false";
      }
    }
    media.addEventListener("change", resume);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("blur", resume);
    window.addEventListener("focus", resume);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", click, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", resume);
    resume();
    return () => {
      cancelAnimationFrame(frame);
      gpu?.dispose();
      media.removeEventListener("change", resume);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("blur", resume);
      window.removeEventListener("focus", resume);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", click);
      document.documentElement.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", resume);
    };
  }, [reduced, contrast]);
  if (contrast) return null;
  return (
    <div className="water" aria-hidden="true">
      {!reduced && <canvas ref={ref} />}
    </div>
  );
});
