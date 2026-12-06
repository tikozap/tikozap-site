import { TIKO_DEBUG } from './tiko-debug.js';

// src/lib/realtime-webrtc.ts

export type RealtimeEvent = {
  type: string;
  item?: { type?: string };
};

export type RealtimeCallbacks = {
  onRemoteStream?: (stream: MediaStream) => void;
  onRealtimeEvent?: (event: RealtimeEvent) => void;
  onUserTranscript?: (text: string) => void;
  onUserTranscriptCompleted?: (text: string) => void;
  onAssistantTranscript?: (text: string) => void;
  onUserSpeechStart?: () => void;
  onUserSpeechStop?: () => void;
  onAssistantSpeechStart?: () => void;
  onAssistantSpeechStop?: () => void;
  onInterrupted?: () => void;
  onError?: (message: string) => void;
};

export type RealtimeConnection = {
  pc: RTCPeerConnection;
  dc: RTCDataChannel;
  audioEl: HTMLAudioElement;
  interrupt: () => void;
  speak: (text: string) => void;
};

export async function connectRealtime(
  clientSecret: string,
  callbacks: RealtimeCallbacks = {},
  signal?: AbortSignal,
  microphoneStream?: MediaStream
): Promise<RealtimeConnection> {
  signal?.throwIfAborted();
  const pc = new RTCPeerConnection();

  const audioEl = document.createElement("audio");
  audioEl.autoplay = true;

  let localStream: MediaStream | null =
    microphoneStream ?? null;

  let connectionFailed = false;
  let disconnectTimer: ReturnType<typeof setTimeout> | null = null;

  function clearDisconnectTimer() {
    if (disconnectTimer !== null) {
      clearTimeout(disconnectTimer);
      disconnectTimer = null;
    }
  }

  function reportConnectionFailure(message: string) {
    if (signal?.aborted || connectionFailed) return;

    connectionFailed = true;
    clearDisconnectTimer();
    callbacks.onError?.(message);
  }

  function cleanup() {
    clearDisconnectTimer();
    pc.onconnectionstatechange = null;
    pc.ontrack = null;

    try {
      localStream?.getTracks().forEach(track => track.stop());
    } catch {}

    try {
      pc.close();
    } catch {}

    try {
      audioEl.pause();
      audioEl.srcObject = null;
    } catch {}
  }

  signal?.addEventListener("abort", cleanup, { once: true });

  try {
    signal?.throwIfAborted();

  pc.ontrack = (e) => {
    audioEl.srcObject = e.streams[0];

    if (callbacks.onRemoteStream && e.streams[0]) {
      try {
        callbacks.onRemoteStream(e.streams[0]);
      } catch (error) {
        console.warn("Remote audio observer failed", error);
      }
    }
  };

  const stream =
    microphoneStream ??
    await navigator.mediaDevices.getUserMedia({
      audio: true,
    });

  localStream = stream;
  signal?.throwIfAborted();

  stream.getTracks().forEach((track) => {
    pc.addTrack(track, stream);
  });

  const dc = pc.createDataChannel("oai-events");

  pc.onconnectionstatechange = () => {
    if (signal?.aborted || connectionFailed) {
      clearDisconnectTimer();
      return;
    }

    const state = pc.connectionState;

    if (state === "failed" || state === "closed") {
      reportConnectionFailure("Voice connection lost.");
      return;
    }

    if (state === "disconnected") {
      if (disconnectTimer === null) {
        disconnectTimer = setTimeout(() => {
          disconnectTimer = null;

          if (
            !signal?.aborted &&
            pc.connectionState === "disconnected"
          ) {
            reportConnectionFailure("Voice connection lost.");
          }
        }, 8000);
      }

      return;
    }

    clearDisconnectTimer();
  };

  dc.onclose = () => {
    reportConnectionFailure("Voice connection closed.");
  };

  function interrupt() {
    if (dc.readyState !== "open") return;

    dc.send(
      JSON.stringify({
        type: "response.cancel",
      })
    );

    dc.send(
      JSON.stringify({
        type: "output_audio_buffer.clear",
      })
    );

    callbacks.onInterrupted?.();
  }

  function speak(text: string) {
    if (dc.readyState !== "open") return;

    const cleaned = text.trim();
    if (!cleaned) return;

    dc.send(
      JSON.stringify({
        type: "response.create",
        response: {
          modalities: ["audio", "text"],
          instructions: cleaned,
        },
      })
    );
  }

  dc.onopen = () => {
    TIKO_DEBUG && console.log("Realtime data channel open");
  };

  dc.onerror = () => {
    reportConnectionFailure("Realtime error");
  };

  dc.onmessage = (event) => {
    try {
      if (signal?.aborted) return;

      const data = JSON.parse(event.data);
      const type = data?.type;

      TIKO_DEBUG && console.log("RT_EVENT", type);

      if (type === "error") {
        const code = data?.error?.code;
        const errorType = data?.error?.type;

        const terminal =
          code === "session_expired" ||
          code === "insufficient_quota" ||
          code === "invalid_api_key" ||
          code === "authentication_error" ||
          errorType === "authentication_error" ||
          errorType === "server_error";

        if (terminal) {
          reportConnectionFailure("Voice service unavailable.");
          return;
        }

        console.warn("Realtime server error", code, errorType);
      }

      if (
        type === "response.done" &&
        data?.response?.status === "failed"
      ) {
        reportConnectionFailure("Voice response failed.");
        return;
      }

      if (
        callbacks.onRealtimeEvent &&
        typeof type === "string"
      ) {
        try {
          callbacks.onRealtimeEvent(data);
        } catch (error) {
          console.warn("Realtime event observer failed", error);
        }
      }

      if (type === "input_audio_buffer.speech_started") {
        callbacks.onUserSpeechStart?.();
      }

      if (type === "input_audio_buffer.speech_stopped") {
        callbacks.onUserSpeechStop?.();
      }

      if (
        type === "conversation.item.input_audio_transcription.delta" &&
        typeof data?.delta === "string"
      ) {
        callbacks.onUserTranscript?.(data.delta);
      }

      if (
        type === "conversation.item.input_audio_transcription.completed" &&
        typeof data?.transcript === "string"
      ) {
        callbacks.onUserTranscriptCompleted?.(data.transcript);
      }

      if (type === "output_audio_buffer.started") {
        callbacks.onAssistantSpeechStart?.();
      }

      if (type === "output_audio_buffer.stopped") {
        callbacks.onAssistantSpeechStop?.();
      }

      if (
        (type === "response.audio_transcript.delta" ||
          type === "response.output_audio_transcript.delta") &&
        typeof data?.delta === "string"
      ) {
        callbacks.onAssistantTranscript?.(data.delta);
      }

      if (
        (type === "response.audio_transcript.done" ||
          type === "response.output_audio_transcript.done") &&
        typeof data?.transcript === "string"
      ) {
        callbacks.onAssistantTranscript?.(data.transcript);
      }
    } catch {}
  };

  const offer = await pc.createOffer();
  signal?.throwIfAborted();
  await pc.setLocalDescription(offer);
  signal?.throwIfAborted();

  const sdpResponse = await fetch(
    "https://api.openai.com/v1/realtime/calls",
    {
      method: "POST",
      body: offer.sdp,
      signal,
      headers: {
        Authorization: `Bearer ${clientSecret}`,
        "Content-Type": "application/sdp",
      },
    }
  );

  if (!sdpResponse.ok) {
    throw new Error(
      `Realtime connection failed (${sdpResponse.status}).`
    );
  }

  const answer = await sdpResponse.text();
  signal?.throwIfAborted();

  await pc.setRemoteDescription({
    type: "answer",
    sdp: answer,
  });

  signal?.throwIfAborted();

  await new Promise<void>((resolve, reject) => {
    function removeListeners() {
      pc.removeEventListener("connectionstatechange", checkReady);
      dc.removeEventListener("open", checkReady);
      dc.removeEventListener("close", checkReady);
      signal?.removeEventListener("abort", onAbort);
    }

    function onAbort() {
      removeListeners();
      reject(new DOMException("Voice setup cancelled.", "AbortError"));
    }

    function checkReady() {
      if (signal?.aborted) {
        onAbort();
        return;
      }

      if (
        connectionFailed ||
        pc.connectionState === "failed" ||
        pc.connectionState === "closed" ||
        dc.readyState === "closed" ||
        dc.readyState === "closing"
      ) {
        removeListeners();
        reject(new Error("Voice connection failed."));
        return;
      }

      if (
        pc.connectionState === "connected" &&
        dc.readyState === "open"
      ) {
        removeListeners();
        resolve();
      }
    }

    pc.addEventListener("connectionstatechange", checkReady);
    dc.addEventListener("open", checkReady);
    dc.addEventListener("close", checkReady);
    signal?.addEventListener("abort", onAbort, { once: true });

    checkReady();
  });

  signal?.throwIfAborted();

  return {
    pc,
    dc,
    audioEl,
    interrupt,
    speak,
  };
  } catch (error) {
    signal?.removeEventListener("abort", cleanup);
    cleanup();
    throw error;
  }
}