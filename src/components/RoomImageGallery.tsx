"use client";

import { useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, Images } from "lucide-react";

export default function RoomImageGallery({ images, name, locale = "en" }: { images: string[]; name: string; locale?: "en" | "ur" }) {
  const urdu = locale === "ur";
  const [active, setActive] = useState(0);
  const reduceMotion = useReducedMotion();
  const usable = images.filter((url) => typeof url === "string" && url.startsWith("https://"));
  if (!usable.length) {
    return <div className="flex h-56 items-center justify-center bg-[var(--surface-muted)] text-[var(--muted)]"><div className="text-center"><Images size={30} className="mx-auto mb-2 opacity-60"/><span className="text-sm">{urdu ? "کمروں کی تصاویر جلد دستیاب ہوں گی" : "Room photos coming soon"}</span></div></div>;
  }
  const previous = () => setActive((value) => (value - 1 + usable.length) % usable.length);
  const next = () => setActive((value) => (value + 1) % usable.length);

  return <div className="room-gallery">
    <div className="relative aspect-[16/10] overflow-hidden bg-[var(--surface-muted)]">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={usable[active]} className="absolute inset-0" initial={reduceMotion ? false : { opacity: 0.35, scale: 1.015 }} animate={{ opacity: 1, scale: 1 }} exit={reduceMotion ? undefined : { opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 0.28 }}>
          <Image src={usable[active]} alt={`${name}, photo ${active + 1}`} fill unoptimized sizes="(max-width: 768px) 100vw, 50vw" className="object-cover"/>
        </motion.div>
      </AnimatePresence>
      {usable.length > 1 && <>
        <button type="button" onClick={previous} aria-label={urdu ? "کمرے کی پچھلی تصویر" : "Previous room photo"} className="absolute left-3 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/35 bg-black/35 text-white backdrop-blur transition hover:bg-black/60"><ChevronLeft size={20}/></button>
        <button type="button" onClick={next} aria-label={urdu ? "کمرے کی اگلی تصویر" : "Next room photo"} className="absolute right-3 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-white/35 bg-black/35 text-white backdrop-blur transition hover:bg-black/60"><ChevronRight size={20}/></button>
        <span className="absolute bottom-3 right-3 rounded-full bg-black/55 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur">{active + 1} / {usable.length}</span>
      </>}
    </div>
    {usable.length > 1 && <div className="no-scrollbar flex gap-2 overflow-x-auto border-t border-[var(--border)] bg-[var(--surface)] p-3" aria-label={urdu ? "کمرے کی تصویر منتخب کریں" : "Choose a room photo"}>
      {usable.map((url, index) => <button key={url + index} type="button" onClick={() => setActive(index)} aria-label={urdu ? `کمرے کی تصویر ${index + 1} دکھائیں` : `Show room photo ${index + 1}`} aria-pressed={active === index} className={`relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 transition ${active === index ? "border-[var(--accent-strong)] opacity-100" : "border-transparent opacity-65 hover:opacity-100"}`}>
        <Image src={url} alt="" fill unoptimized sizes="96px" className="object-cover"/>
      </button>)}
    </div>}
  </div>;
}
