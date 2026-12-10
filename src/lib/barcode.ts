// Reading the new meter's barcode with the phone's camera. Uses the phone's own reader when it has one
// (Chrome on Android), otherwise ZXing (iPhone and the rest), loaded only when the scanner opens.

type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type Stop = () => void;

export type ScanHandle = { stop: Stop; torch: (on: boolean) => Promise<boolean>; canTorch: boolean };

export async function startScan(video: HTMLVideoElement, onCode: (text: string) => void, onError: (e: unknown) => void): Promise<ScanHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  video.srcObject = stream; video.setAttribute("playsinline", "true"); video.muted = true;
  await video.play().catch(() => {});
  const track = stream.getVideoTracks()[0];
  const caps = (track.getCapabilities?.() ?? {}) as { torch?: boolean };
  let alive = true;
  const stop = () => { alive = false; stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
  const BD = (window as unknown as { BarcodeDetector?: new (o?: { formats: string[] }) => Detector }).BarcodeDetector;
  try {
    if (BD) {
      const det = new BD({ formats: ["code_128", "code_39", "ean_13", "ean_8", "itf", "codabar", "qr_code", "data_matrix"] });
      const tick = async () => {
        if (!alive) return;
        try { const r = await det.detect(video); if (r[0]?.rawValue) { onCode(r[0].rawValue); return; } } catch { /* frame not ready */ }
        setTimeout(tick, 120);
      };
      void tick();
    } else {
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      const reader = new BrowserMultiFormatReader(undefined, { delayBetweenScanAttempts: 120 });
      const controls = await reader.decodeFromStream(stream, video, (res) => { if (res && alive) onCode(res.getText()); });
      const prev = stop;
      return { stop: () => { controls.stop(); prev(); }, canTorch: !!caps.torch, torch: (on) => setTorch(track, on) };
    }
  } catch (e) { stop(); onError(e); }
  return { stop, canTorch: !!caps.torch, torch: (on) => setTorch(track, on) };
}
async function setTorch(track: MediaStreamTrack, on: boolean): Promise<boolean> {
  try { await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }); return on; } catch { return false; }
}
