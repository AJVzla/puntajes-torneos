"use client";

import { useEffect, useRef } from "react";

type Handlers = {
  onNext: () => void;
  onRandom: () => void;
  onEnter: () => void;
  onEscape: () => void;
  onUndo: () => void;
  onPoints: (points: number) => void;
};

const DIGIT_WINDOW_MS = 1200;

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/**
 * Atajos del panel: → siguiente · R aleatorio · Enter revelar · Esc cancelar ·
 * Z deshacer último reveal · números para tipear el puntaje (ej. "9" y "5" = 95).
 * Mientras se escribe en un campo, solo Enter y Esc funcionan.
 */
export function useControlShortcuts(handlers: Handlers) {
  const ref = useRef(handlers);
  const buffer = useRef({ value: "", at: 0 });

  useEffect(() => {
    ref.current = handlers;
  });

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const h = ref.current;
      const typing = isTyping(event.target);

      if (
        event.key === "Enter" &&
        !(event.target instanceof HTMLButtonElement)
      ) {
        event.preventDefault();
        h.onEnter();
        return;
      }
      if (event.key === "Escape") return h.onEscape();
      if (typing) return;

      if (event.key === "ArrowRight") {
        event.preventDefault();
        h.onNext();
      } else if (event.key === "r" || event.key === "R") {
        h.onRandom();
      } else if (event.key === "z" || event.key === "Z") {
        h.onUndo();
      } else if (/^\d$/.test(event.key)) {
        const now = Date.now();
        const previous =
          now - buffer.current.at < DIGIT_WINDOW_MS ? buffer.current.value : "";
        let value = `${previous}${event.key}`;
        if (Number(value) > 100) value = event.key;
        buffer.current = { value, at: now };
        h.onPoints(Number(value));
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
