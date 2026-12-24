"use client";

import { useEffect, useRef, useState } from "react";

export type CameraProblem = "denied" | "missing" | "insecure";
type Detector = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type DetectorClass = {
  new (options: { formats: string[] }): Detector;
  getSupportedFormats: () => Promise<string[]>;
};

const EVERY_MS = 120;
/** Large enough for a code across a classroom, and small enough for an older phone. */
const LONGEST_SIDE = 960;

/** The phone's own reader where there is one, such as on Android. Otherwise a reader in JavaScript. */
async function createReader(): Promise<(canvas: HTMLCanvasElement) => Promise<string | undefined>> {
  const Native = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (Native && (await Native.getSupportedFormats().catch(() => [] as string[])).includes("qr_code")) {
    const detector = new Native({ formats: ["qr_code"] });
    return async (canvas) => (await detector.detect(canvas))[0]?.rawValue;
  }
  const { decodeQR } = await import("qr/decode.js");
  return async (canvas) => {
    const image = canvas
      .getContext("2d", { willReadFrequently: true })!
      .getImageData(0, 0, canvas.width, canvas.height);
    try {
      return decodeQR(image);
    } catch {
      // No code in this picture.
      return undefined;
    }
  };
}

type Props = {
  label: string;
  onStart: () => void;
  onRead: (text: string) => void;
  onProblem: (problem: CameraProblem) => void;
};

/** Shows the camera and reports the first QR code it sees. Turns the camera off when it leaves the page. */
export function Scanner({ label, onStart, onRead, onProblem }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;
    let isStopped = false;

    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return onProblem("insecure");
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
        });
      } catch (error) {
        if (!isStopped) onProblem((error as DOMException).name === "NotAllowedError" ? "denied" : "missing");
        return;
      }
      const element = video.current;
      if (isStopped || !element) return stream.getTracks().forEach((track) => track.stop());
      element.srcObject = stream;
      await element.play().catch(() => undefined);
      const read = await createReader();
      if (isStopped) return;
      setIsReady(true);
      onStart();

      const canvas = document.createElement("canvas");
      const look = async () => {
        const { videoWidth: width, videoHeight: height } = element;
        if (width > 0 && height > 0) {
          const scale = Math.min(1, LONGEST_SIDE / Math.max(width, height));
          canvas.width = Math.round(width * scale);
          canvas.height = Math.round(height * scale);
          canvas.getContext("2d", { willReadFrequently: true })!.drawImage(element, 0, 0, canvas.width, canvas.height);
          const text = await read(canvas).catch(() => undefined);
          if (isStopped) return;
          if (text) return onRead(text);
        }
        timer = setTimeout(look, EVERY_MS);
      };
      await look();
    };
    void start();

    return () => {
      isStopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [onStart, onRead, onProblem]);

  return (
    <video
      ref={video}
      muted
      playsInline
      aria-label={label}
      data-ready={isReady}
      className="size-full rounded-md bg-black object-cover"
    />
  );
}
