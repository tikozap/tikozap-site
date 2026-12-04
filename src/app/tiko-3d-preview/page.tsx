"use client";

import { useState } from "react";
import Tiko3D from "@/components/Tiko3D";

export default function Tiko3DPreviewPage() {
  const [mode, setMode] = useState<
    "floating" | "working"
  >("working");

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#f5f6f8",
        padding: "24px 12px",
        fontFamily: "Arial, sans-serif",
        color: "#20242a",
      }}
    >
      <h1
        style={{
          textAlign: "center",
          fontSize: 22,
          fontWeight: 600,
          marginBottom: 8,
        }}
      >
        Tiko 3D — Integration Preview
      </h1>

      <p
        style={{
          textAlign: "center",
          fontSize: 13,
          color: "#64748b",
          marginBottom: 20,
        }}
      >
        Next.js · Production Engine · Stage A
      </p>

      <div
        style={{
          display: "flex",
          justifyContent: "center",
          gap: 12,
          marginBottom: 20,
        }}
      >
        {(["working", "floating"] as const).map(
          item => (
            <button
              key={item}
              onClick={() => setMode(item)}
              style={{
                padding: "9px 18px",
                borderRadius: 8,
                border: "1px solid #dce0e5",
                background:
                  mode === item ? "#0b74ff" : "#fff",
                color:
                  mode === item ? "#fff" : "#20242a",
                cursor: "pointer",
              }}
            >
              {item === "working"
                ? "Working"
                : "Floating"}
            </button>
          )
        )}
      </div>

      <div
        style={{
          width: "min(420px, 100%)",
          height: 555,
          margin: "0 auto",
          background:
            mode === "working" ? "#fff" : "transparent",
          borderRadius: 20,
          overflow: "hidden",
          boxShadow:
            mode === "working"
              ? "0 8px 32px rgba(0,0,0,0.08)"
              : "none",
        }}
      >
        <Tiko3D
          mode={mode}
          onActivate={() => setMode("working")}
        />
      </div>

      <p
        style={{
          textAlign: "center",
          fontSize: 12,
          color: "#64748b",
          marginTop: 20,
        }}
      >
        Mode: {mode} · Target working height: 150 px
      </p>
    </main>
  );
}
