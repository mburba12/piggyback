"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import { scanAction } from "@/lib/actions/member";

export function Scanner() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const busy = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const router = useRouter();

  async function submit(payload: string) {
    if (busy.current) return;
    busy.current = true;
    const res = await scanAction(payload);
    if (res.orderId) {
      router.push(`/orders/${res.orderId}`);
      return;
    }
    setError(res.error ?? "Scan failed");
    setTimeout(() => { busy.current = false; }, 2000);
  }

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamError("Camera needs HTTPS. Use the requester's 6-digit code on the order screen instead.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        const tick = () => {
          const canvas = canvasRef.current;
          if (canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
            ctx.drawImage(video, 0, 0);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
            if (code?.data?.startsWith("pb1.")) submit(code.data);
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      } catch {
        setCamError("Couldn't open the camera. Allow camera access, or use the 6-digit code on the order screen.");
      }
    })();
    return () => {
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="stack">
      {error && <div className="alert error">{error}</div>}
      {camError ? <div className="alert info">{camError}</div> : <video ref={videoRef} className="scanner" playsInline muted />}
      <canvas ref={canvasRef} hidden />
      <details>
        <summary className="muted">Paste a code instead</summary>
        <div className="row" style={{ marginTop: 8 }}>
          <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="pb1.…" />
          <button className="btn sm" onClick={() => submit(manual)}>Confirm</button>
        </div>
      </details>
    </div>
  );
}
