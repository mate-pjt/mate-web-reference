"use client";

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";

/** 손가락으로 연 설명은 마우스처럼 벗어나는 순간이 없다. ref를 단 그래프의 바깥을 누르면 닫는다. */
export function useCloseOutside(setIndex: (index: null) => void) {
  const plot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const closeOutside = (event: globalThis.PointerEvent) => { if (!plot.current?.contains(event.target as Node)) setIndex(null); };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [setIndex]);
  return plot;
}

/** 가로로 똑같이 나눈 칸 중 마우스가 놓였거나 손가락으로 누른 칸을 찾는다. 점이 작아도 칸 전체가 반응하고, 누른 칸을 다시 누르면 닫는다. */
export function useHoveredIndex(count: number) {
  const [index, setIndex] = useState<number | null>(null);
  const ref = useCloseOutside(setIndex);
  const closesOnTap = useRef(false);
  const indexAt = (event: MouseEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return Math.min(Math.max(Math.floor(((event.clientX - box.left) / box.width) * count), 0), count - 1);
  };
  const isMouse = (event: PointerEvent<HTMLElement>) => event.pointerType === "mouse";
  return {
    index: index !== null && index < count ? index : null,
    indexAt,
    handlers: {
      ref,
      onPointerMove: (event: PointerEvent<HTMLElement>) => { if (isMouse(event)) setIndex(indexAt(event)); },
      onPointerLeave: (event: PointerEvent<HTMLElement>) => { if (isMouse(event)) setIndex(null); },
      onPointerDown: (event: PointerEvent<HTMLElement>) => { closesOnTap.current = !isMouse(event) && index === indexAt(event); },
      onClick: (event: MouseEvent<HTMLElement>) => { setIndex(closesOnTap.current ? null : indexAt(event)); closesOnTap.current = false; },
    },
  };
}
