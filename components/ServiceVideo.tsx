"use client";

import { useEffect, useRef } from "react";

type Props = { title: string; video?: string; poster?: string; youtubeId?: string };

// YouTube iframe commands (needs enablejsapi=1 on the embed).
const ytCommand = (frame: HTMLIFrameElement, func: "playVideo" | "pauseVideo") =>
  frame.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args: [] }), "*");

export default function ServiceVideo({ video, poster, title, youtubeId }: Props) {
  const ref = useRef<HTMLVideoElement & HTMLIFrameElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const isYouTube = el.tagName === "IFRAME";
    let ready = !isYouTube;
    const player = {
      getBoundingClientRect: () => el.getBoundingClientRect(),
      closest: (sel: string) => el.closest(sel),
      play: (): Promise<void> => {
        if (!isYouTube) return el.play();
        if (ready) ytCommand(el, "playVideo");
        return Promise.resolve();
      },
      pause: () => {
        if (!isYouTube) el.pause();
        else if (ready) ytCommand(el, "pauseVideo");
      },
    };
    // The iframe "load" event fires before YouTube's player is ready, so ask it to
    // report in and start obeying play/pause only once it has.
    const onLoad = () => el.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: title, channel: "widget" }), "*");
    const onMessage = (e: MessageEvent) => {
      if (ready || e.source !== el.contentWindow || typeof e.data !== "string") return;
      if (!e.data.includes("onReady") && !e.data.includes("initialDelivery") && !e.data.includes("infoDelivery")) return;
      ready = true;
      autoActive = false;
      sync();
    };
    if (isYouTube) {
      el.addEventListener("load", onLoad);
      window.addEventListener("message", onMessage);
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let disposed = false;
    let frame = 0;
    let autoActive = false;
    const shouldPlay = () => {
      const bounds = player.getBoundingClientRect();
      const nextCard = player.closest(".service-card")?.nextElementSibling;
      // Sticky cards overlap: only the uncovered portion counts as visible.
      const nextTop = nextCard?.getBoundingClientRect().top ?? window.innerHeight;
      const visibleHeight = Math.min(bounds.bottom, window.innerHeight, nextTop) - Math.max(bounds.top, 72);
      return visible && visibleHeight >= bounds.height * 0.35 && !document.hidden && !reduced.matches && !disposed;
    };
    const sync = () => {
      const active = shouldPlay();
      if (active === autoActive) return;
      autoActive = active;
      if (active) {
        player.play().then(() => { if (!shouldPlay()) player.pause(); }).catch(() => {
          // Native controls remain available when a browser blocks autoplay.
        });
      } else {
        player.pause();
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.35;
      sync();
    }, { threshold: [0, 0.35], rootMargin: "-72px 0px 0px 0px" });
    observer.observe(el);
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; sync(); });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", sync);
    return () => {
      disposed = true;
      if (isYouTube) {
        el.removeEventListener("load", onLoad);
        window.removeEventListener("message", onMessage);
      }
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      document.removeEventListener("visibilitychange", sync);
      reduced.removeEventListener("change", sync);
      player.pause();
    };
  }, []);

  if (youtubeId) {
    const params = new URLSearchParams({
      enablejsapi: "1",
      mute: "1",
      playsinline: "1",
      loop: "1",
      playlist: youtubeId,
      rel: "0",
      modestbranding: "1",
    });
    return (
      <iframe
        ref={ref}
        className="service-embed"
        src={`https://www.youtube.com/embed/${youtubeId}?${params}`}
        title={`${title} example`}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        loading="lazy"
      />
    );
  }

  return (
    <video ref={ref} controls muted loop playsInline preload="metadata" poster={`/services/${poster}`} aria-label={`${title} example`}>
      <source src={`/services/${video}`} type="video/mp4" />
      <a href={`/services/${video}`}>Watch the {title} example</a>
    </video>
  );
}
