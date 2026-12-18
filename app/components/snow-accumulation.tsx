"use client";

import { useEffect, useRef } from "react";

import { subscribeAppearance } from "@/src/lib/theme";

const namedPanels = ".glass-panel, .winter-home-hero, .winter-solar-header, .solar-panel, .solar-overview-card";
const panelCandidates = `${namedPanels}, :is(main, aside) :is(a[class], article, details, div, fieldset, figure, header, li[class], section)`;
const growthMs = 14_000;
const brushRadius = 24;

type Point = { x: number; y: number };
type Crumb = Point & { born: number; drift: number; size: number };
type Bank = { cleared: Map<number, number>; appeared: number };

function isSnowPanel(element: Element, bounds: DOMRectReadOnly) {
  if (element.matches(namedPanels)) return true;
  if (bounds.width < 64 || bounds.height < 42 || element.parentElement?.closest(".leaflet-container")) return false;

  const style = window.getComputedStyle(element);
  const outlined = parseFloat(style.borderTopWidth) > 0 && parseFloat(style.borderBottomWidth) > 0;
  const rounded = parseFloat(style.borderTopLeftRadius) > 0 || parseFloat(style.borderTopRightRadius) > 0;
  const filled = style.backgroundImage !== "none" || !["transparent", "rgba(0, 0, 0, 0)"].includes(style.backgroundColor);
  return outlined || (rounded && filled);
}

function shovelCursor() {
  const icon = document.createElement("canvas");
  icon.width = 46;
  icon.height = 46;
  const draw = icon.getContext("2d");
  if (!draw) return "auto";

  draw.translate(14, 33);
  draw.rotate(Math.PI / 5);
  draw.lineJoin = "round";

  draw.fillStyle = "#b77942";
  draw.strokeStyle = "#302032";
  draw.lineWidth = 1.5;
  draw.beginPath();
  draw.roundRect(-2, -30, 4, 24, 1);
  draw.fill();
  draw.stroke();

  draw.fillStyle = "#91cfff";
  draw.beginPath();
  draw.roundRect(-5, -35, 10, 7, 2.5);
  draw.fill();
  draw.stroke();

  draw.fillStyle = "#3387b6";
  draw.strokeStyle = "#effaff";
  draw.beginPath();
  draw.moveTo(-8, -9);
  draw.lineTo(8, -9);
  draw.lineTo(10, 1);
  draw.quadraticCurveTo(10, 5, 6, 5);
  draw.lineTo(-6, 5);
  draw.quadraticCurveTo(-10, 5, -10, 1);
  draw.closePath();
  draw.fill();
  draw.stroke();

  return `url("${icon.toDataURL()}") 14 33, auto`;
}

export function SnowAccumulation() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = ref.current;
    const drawing = element?.getContext("2d");
    if (!element || !drawing) return;
    const canvas = element;
    const context = drawing;

    const root = document.documentElement;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const banks = new Map<Element, Bank>();
    let crumbs: Crumb[] = [];
    let pointer: Point | undefined;
    let frame = 0;
    let running = false;
    let lastPaint = 0;
    let activeTime = 0;
    let panelsChanged = true;

    const visible = new Set<Element>();
    const intersections = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && banks.has(entry.target) && isSnowPanel(entry.target, entry.boundingClientRect)) {
          visible.add(entry.target);
        } else {
          visible.delete(entry.target);
        }
      }
    });
    const containsElement = (nodes: NodeList) => Array.from(nodes).some((node) => node.nodeType === Node.ELEMENT_NODE);
    const mutations = new MutationObserver((records) => {
      panelsChanged ||= records.some(({ addedNodes, removedNodes }) => containsElement(addedNodes) || containsElement(removedNodes));
    });

    function collectPanels() {
      const current = new Set(document.querySelectorAll(panelCandidates));
      for (const panel of banks.keys()) {
        if (current.has(panel)) continue;
        intersections.unobserve(panel);
        visible.delete(panel);
        banks.delete(panel);
      }
      for (const panel of current) {
        if (banks.has(panel)) continue;
        banks.set(panel, { cleared: new Map(), appeared: activeTime });
        intersections.observe(panel);
      }
    }

    function edge(panel: Element) {
      const { left, top, width } = panel.getBoundingClientRect();
      if (width < 64 || top < 0 || top > window.innerHeight) return;
      const inset = Math.min(24, width * 0.1);
      const count = Math.ceil((width - inset * 2) / 16);
      return { x: left + inset, y: top + 1, step: (width - inset * 2) / count, count };
    }

    function height(bank: Bank, index: number) {
      const cleared = bank.cleared.get(index);
      const age = activeTime - (cleared ?? bank.appeared);
      if (cleared !== undefined && age >= growthMs) bank.cleared.delete(index);
      const shape = 8.5 + 2.3 * Math.sin(index * 2.4) + 1.8 * Math.cos(index * 0.8);
      return Math.min(1, age / growthMs) * shape;
    }

    function sweep(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      const end = { x: event.clientX, y: event.clientY };
      const start = pointer ?? end;
      pointer = end;
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const distanceSquared = dx * dx + dy * dy;
      let nearSnow = false;
      for (const panel of visible) {
        const bank = banks.get(panel);
        const ledge = edge(panel);
        if (!bank || !ledge || Math.min(start.y, end.y) > ledge.y + brushRadius ||
          Math.max(start.y, end.y) < ledge.y - brushRadius) continue;
        if (Math.abs(end.y - ledge.y) <= brushRadius &&
          end.x >= ledge.x - 6 && end.x <= ledge.x + ledge.step * ledge.count + 6) {
          nearSnow = true;
        }
        for (let index = 1; index < ledge.count; index++) {
          const x = ledge.x + index * ledge.step;
          const projection = distanceSquared ? ((x - start.x) * dx + (ledge.y - start.y) * dy) / distanceSquared : 0;
          const along = Math.max(0, Math.min(1, projection));
          const distance = Math.hypot(x - start.x - along * dx, ledge.y - start.y - along * dy);
          if (distance > brushRadius || height(bank, index) < 0.8) continue;
          bank.cleared.set(index, activeTime);
          for (let i = 0; i < 3 && crumbs.length < 240; i++) {
            crumbs.push({ x: x + (Math.random() - 0.5) * 12, y: ledge.y - 2, born: activeTime,
              drift: dx * 0.15 + (Math.random() - 0.5) * 18, size: 0.9 + Math.random() * 1.6 });
          }
        }
      }
      root.toggleAttribute("data-winter-shovel", nearSnow);
    }

    function resetPointer() {
      pointer = undefined;
      root.removeAttribute("data-winter-shovel");
    }

    function paint(now: number) {
      frame = requestAnimationFrame(paint);
      if (now - lastPaint < 32) return;
      activeTime += Math.min(64, now - lastPaint);
      lastPaint = now;
      if (panelsChanged) {
        collectPanels();
        panelsChanged = false;
      }

      const width = window.innerWidth;
      const heightPx = window.innerHeight;
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.round(width * scale);
      const pixelHeight = Math.round(heightPx * scale);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.clearRect(0, 0, width, heightPx);
      context.fillStyle = "#f3faff";
      for (const panel of visible) {
        const bank = banks.get(panel);
        const ledge = edge(panel);
        if (!bank || !ledge) continue;
        const { x, y, step, count } = ledge;

        context.beginPath();
        context.moveTo(x, y);
        let previousY = y;
        for (let index = 1; index < count; index++) {
          const pointX = x + index * step;
          const pointY = y - height(bank, index);
          context.bezierCurveTo(pointX - step * 0.55, previousY, pointX - step * 0.45, pointY, pointX, pointY);
          previousY = pointY;
        }
        const endX = x + count * step;
        context.bezierCurveTo(endX - step * 0.55, previousY, endX - step * 0.45, y, endX, y);
        context.closePath();
        context.fill();
      }

      crumbs = crumbs.filter((crumb) => activeTime - crumb.born < 770);
      for (const crumb of crumbs) {
        const age = (activeTime - crumb.born) / 770;
        context.globalAlpha = 1 - age;
        context.beginPath();
        context.arc(crumb.x + crumb.drift * age, crumb.y + 24 * age + 82 * age * age, crumb.size, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
    }

    function pause() {
      running = false;
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", sweep);
      root.removeEventListener("pointerleave", resetPointer);
      window.removeEventListener("blur", resetPointer);
      window.removeEventListener("scroll", resetPointer, true);
      resetPointer();
    }

    function sync() {
      const snowing = root.hasAttribute("data-winter") && root.hasAttribute("data-winter-snow") && !motion.matches;
      if (!snowing) {
        pause();
        mutations.disconnect();
        intersections.disconnect();
        visible.clear();
        banks.clear();
        crumbs = [];
        panelsChanged = true;
        context.clearRect(0, 0, window.innerWidth, window.innerHeight);
        return;
      }
      if (document.hidden) {
        pause();
        return;
      }
      if (running) return;
      running = true;
      if (!root.style.getPropertyValue("--winter-shovel-cursor")) {
        root.style.setProperty("--winter-shovel-cursor", shovelCursor());
      }
      lastPaint = performance.now();
      mutations.observe(document.body, { childList: true, subtree: true });
      window.addEventListener("pointermove", sweep, { passive: true });
      root.addEventListener("pointerleave", resetPointer);
      window.addEventListener("blur", resetPointer);
      window.addEventListener("scroll", resetPointer, { capture: true, passive: true });
      frame = requestAnimationFrame(paint);
    }

    const unsubscribe = subscribeAppearance(sync);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      pause();
      mutations.disconnect();
      intersections.disconnect();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      unsubscribe();
      root.style.removeProperty("--winter-shovel-cursor");
    };
  }, []);

  return <canvas ref={ref} className="winter-snow-accumulation" aria-hidden="true" />;
}
