import { useLayoutEffect, useRef } from "react";

// Затемняем только тот край, за которым ещё есть содержимое.
export function ScrollFade({ children, ...props }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const update = () => {
      el.style.setProperty("--fade-left", el.scrollLeft > 2 ? "24px" : "0px");
      el.style.setProperty("--fade-right", el.scrollWidth - el.clientWidth - el.scrollLeft > 2 ? "24px" : "0px");
    };
    const resize = new ResizeObserver(update);
    resize.observe(el);
    for (const child of el.children) resize.observe(child);
    el.addEventListener("scroll", update, { passive: true });
    update();
    return () => { resize.disconnect(); el.removeEventListener("scroll", update); };
  }, [children]);
  return <div ref={ref} {...props} data-no-swipe>{children}</div>;
}
