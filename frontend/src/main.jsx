import React from "react";
import { createRoot } from "react-dom/client";
import { MoodWaveApp } from "../../src/app/(frontend)/components/MoodWaveApp.tsx";
import AudioLibrary from "./AudioLibrary.jsx";

const audioDemo = import.meta.env.VITE_AUDIO_DEMO_ONLY === "1";

async function start() {
  if (audioDemo) await import("./styles.css");
  else await import("../../src/app/(frontend)/styles.css");
  createRoot(document.getElementById("root")).render(audioDemo
    ? <div className="layout"><main className="phone screen"><AudioLibrary /></main></div>
    : <MoodWaveApp
        apiBase={import.meta.env.VITE_NGROK_EVALUATION === "1" ? "" : (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000")}
        evaluation={import.meta.env.VITE_NGROK_EVALUATION === "1"}
      />);
}
start();
