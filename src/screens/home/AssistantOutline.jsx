import { useId, useLayoutEffect, useRef, useState } from "react";

// На прямом участке контура два плавных изгиба образуют одну волну.
function outline(width, height, position, topLift, bottomLift) {
  const r = height / 2;
  const half = Math.min(28, (width - height) / 4);
  const x = r + half + position * (width - height - 2 * half);
  return `M ${r} 0 H ${x - half}
    C ${x - half / 2} 0 ${x - half / 2} ${-topLift} ${x} ${-topLift}
    S ${x + half / 2} 0 ${x + half} 0 H ${width - r}
    A ${r} ${r} 0 0 1 ${width - r} ${height} H ${x + half}
    C ${x + half / 2} ${height} ${x + half / 2} ${height + bottomLift} ${x} ${height + bottomLift}
    S ${x - half / 2} ${height} ${x - half} ${height} H ${r}
    A ${r} ${r} 0 0 1 ${r} 0 Z`.replace(/\s+/g, " ");
}

function AssistantOutline() {
  const fillId = useId();
  const ref = useRef(null);
  useLayoutEffect(() => {
    const svg = ref.current;
    function fit() {
      const { width, height } = svg.getBoundingClientRect();
      if (width < height || !height) return;
      svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
      svg.querySelector("path").setAttribute("d", outline(width, height, 0, 0, 0));
      for (const [name, position, top, bottom] of [
        ["start", 0, 0, 0], ["upper", 0.5, 3, 0], ["turn", 1, 0, 0], ["lower", 0.5, 0, 3],
      ]) {
        svg.style.setProperty(`--rim-${name}`, `path("${outline(width, height, position, top, bottom)}")`);
      }
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);
  return (
    <svg ref={ref} className="nx-assistant-outline" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={fillId}>
          <stop stopColor="var(--action-mint)" stopOpacity=".2" />
          <stop offset="1" stopColor="var(--assistant-sky)" stopOpacity=".2" />
        </linearGradient>
      </defs>
      <path fill={`url(#${fillId})`} />
    </svg>
  );
}

export function AssistantShortcut({ className, children, ...props }) {
  const [held, setHeld] = useState(false);
  return (
    <button type="button" {...props} className={`${className} nx-assistant-shortcut`}
      data-held={held || undefined}
      onPointerDown={event => { if (event.pointerType !== "mouse") setHeld(true); }}
      onPointerUp={() => setHeld(false)} onPointerCancel={() => setHeld(false)}
      onPointerLeave={() => setHeld(false)} onBlur={() => setHeld(false)}>
      <AssistantOutline />
      {children}
    </button>
  );
}
