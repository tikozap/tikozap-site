"use client";

import { useState } from "react";
import { Pencil, Mic, X } from "lucide-react";
import Tiko3D from "@/components/Tiko3D";

type Entry = "head" | "text" | "voice";

export default function Tiko3DPreviewPage() {
  const [mode, setMode] = useState<
    "floating" | "working"
  >("floating");

  const [entry, setEntry] =
    useState<Entry | null>(null);

  const working = mode === "working";

  function openWorkspace(nextEntry: Entry) {
    setEntry(nextEntry);
    setMode("working");
  }

  function closeWorkspace() {
    setEntry(null);
    setMode("floating");
  }

  return (
    <main className="preview-page">

      <h1>Tiko 3D — Integration Preview</h1>

      <p className="preview-subtitle">
        Next.js · Production Engine · Stage B
      </p>

      <div
        className="tiko-environment"
        data-mode={mode}
      >

        <header
          className="tiko-header"
          hidden={!working}
        >
          <span>Tiko</span>

          <button
            type="button"
            className="tiko-close"
            aria-label="Close Tiko workspace"
            onClick={closeWorkspace}
          >
            <X size={21} strokeWidth={1.8} />
          </button>
        </header>

        <div className="tiko-stage">
          <Tiko3D
            mode={mode}
            onActivate={() => openWorkspace("head")}
          />
        </div>

        <div className="tiko-actions">

          <button
            type="button"
            aria-label="Type to Tiko"
            title="Type to Tiko"
            aria-pressed={entry === "text"}
            onClick={() => openWorkspace("text")}
          >
            <Pencil size={21} strokeWidth={1.7} />
          </button>

          <button
            type="button"
            aria-label="Speak to Tiko"
            title="Speak to Tiko"
            aria-pressed={entry === "voice"}
            onClick={() => openWorkspace("voice")}
          >
            <Mic size={21} strokeWidth={1.7} />
          </button>

        </div>
      </div>

      <p
        className="preview-status"
        aria-live="polite"
      >
        Mode: {mode}
        {" · "}
        Entry: {entry ?? "none"}
      </p>

      <style jsx>{`
        .preview-page {
          min-height: 100vh;
          background: #f5f6f8;
          padding: 24px 12px;
          font-family: Arial, sans-serif;
          color: #20242a;
        }

        h1 {
          text-align: center;
          font-size: 22px;
          font-weight: 600;
          margin-bottom: 8px;
        }

        .preview-subtitle {
          text-align: center;
          font-size: 13px;
          color: #64748b;
          margin-bottom: 20px;
        }

        .tiko-environment {
          position: relative;
          width: min(420px, 100%);
          height: 555px;
          margin: 0 auto;
          overflow: hidden;
          border-radius: 20px;
          background: transparent;
        }

        .tiko-environment[data-mode="working"] {
          background: #ffffff;
          box-shadow:
            0 8px 32px rgba(0, 0, 0, 0.08);
        }

        .tiko-header {
          position: absolute;
          inset: 0 0 auto 0;
          height: 54px;
          background: #0b74ff;
          color: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 15px;
          font-weight: 600;
          z-index: 2;
        }

        .tiko-header[hidden] {
          display: none;
        }

        .tiko-close {
          position: absolute;
          right: 5px;
          width: 44px;
          height: 44px;
          display: grid;
          place-items: center;
          background: transparent;
          border: none;
          color: #ffffff;
          cursor: pointer;
        }

        .tiko-stage {
          position: absolute;
          inset: 0 0 70px;
        }

        .tiko-environment[data-mode="working"]
        .tiko-stage {
          top: 94px;
          bottom: 132px;
        }

        .tiko-actions {
          position: absolute;
          bottom: 12px;
          left: 0;
          right: 0;
          display: flex;
          justify-content: center;
          gap: 15px;
          z-index: 2;
          pointer-events: none;
        }

        .tiko-actions button {
          width: 44px;
          height: 44px;
          display: grid;
          place-items: center;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.8);
          border: 1px solid #e5e7eb;
          color: #30343a;
          cursor: pointer;
          pointer-events: auto;
        }

        .tiko-environment[data-mode="working"]
        .tiko-actions {
          bottom: 79px;
          gap: 24px;
        }

        .tiko-environment[data-mode="working"]
        .tiko-actions button {
          background: transparent;
          border-color: transparent;
        }

        .tiko-actions button[aria-pressed="true"] {
          color: #0b74ff;
        }

        .tiko-actions button:focus-visible,
        .tiko-close:focus-visible {
          outline: 2px solid #64748b;
          outline-offset: 3px;
        }

        .tiko-actions button,
        .tiko-close {
          box-sizing: border-box;
          padding: 0;
          min-width: 44px;
          min-height: 44px;
        }

        .tiko-actions button :global(svg),
        .tiko-close :global(svg) {
          display: block;
          width: 21px;
          height: 21px;
          min-width: 21px;
          min-height: 21px;
          max-width: none;
          max-height: none;
          flex-shrink: 0;
        }

        .preview-status {
          text-align: center;
          font-size: 12px;
          color: #64748b;
          margin-top: 20px;
        }
      `}</style>
    </main>
  );
}
