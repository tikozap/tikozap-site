"use client";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import type {
  TikoEngine,
  TikoMode,
} from "@/lib/tiko3d/tiko-engine";

interface Tiko3DProps {
  mode?: TikoMode;
  visible?: boolean;
  className?: string;
  onActivate?: () => void;
}

export default function Tiko3D({
  mode = "working",
  visible = true,
  className,
  onActivate,
}: Tiko3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<TikoEngine | null>(null);
  const modeRef = useRef(mode);
  const visibleRef = useRef(visible);

  const [status, setStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");

  useEffect(() => {
    modeRef.current = mode;
    engineRef.current?.setMode(mode);
  }, [mode]);

  useEffect(() => {
    visibleRef.current = visible;
    engineRef.current?.setVisible(visible);
  }, [visible]);

  useEffect(() => {
    let cancelled = false;
    let engine: TikoEngine | null = null;

    async function initialize() {
      try {
        const { TikoEngine } = await import(
          "@/lib/tiko3d/tiko-engine"
        );

        if (cancelled || !containerRef.current) {
          return;
        }

        engine = new TikoEngine(
          containerRef.current,
          {
            mode: modeRef.current,
            visible: visibleRef.current,
          }
        );

        engineRef.current = engine;

        await engine.initialize();

        if (cancelled) {
          engine.dispose();
          return;
        }

        setStatus("ready");
      } catch (error) {
        engine?.dispose();

        if (engineRef.current === engine) {
          engineRef.current = null;
        }

        if (!cancelled) {
          console.error(
            "[Tiko3D] Initialization failed:",
            error
          );

          setStatus("error");
        }
      }
    }

    initialize();

    return () => {
      cancelled = true;

      engine?.dispose();

      if (engineRef.current === engine) {
        engineRef.current = null;
      }
    };
  }, []);

  return (
    <div
      className={className}
      onPointerMove={event => {
        const hit =
          mode === "floating" &&
          Boolean(onActivate) &&
          engineRef.current?.hitTest(
            event.clientX,
            event.clientY
          );

        event.currentTarget.style.cursor =
          hit ? "pointer" : "default";
      }}
      onPointerLeave={event => {
        event.currentTarget.style.cursor = "default";
      }}
      onClick={event => {
        if (mode !== "floating" || !onActivate) {
          return;
        }

        if (
          engineRef.current?.hitTest(
            event.clientX,
            event.clientY
          )
        ) {
          event.currentTarget.style.cursor = "default";
          onActivate();
        }
      }}
      role="img"
      aria-label="Tiko, the TikoZap assistant"
      data-tiko-mode={mode}
      data-tiko-visible={visible}
      data-tiko-status={status}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
      }}
    >
      <div
        ref={containerRef}
        style={{
          position: "absolute",
          inset: 0,
        }}
      />

      {status !== "ready" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            pointerEvents: "none",
          }}
        >
          <img
            src="/orb-final.png"
            alt=""
            width={150}
            height={150}
            style={{
              objectFit: "contain",
              maxWidth: "100%",
              maxHeight: "100%",
            }}
          />
        </div>
      )}
    </div>
  );
}
