import { useEffect } from "react";

export function Toast({ text, onDone }: { text: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!text) return;
    const id = setTimeout(onDone, 2200);
    return () => clearTimeout(id);
  }, [text, onDone]);
  if (!text) return null;
  return (
    <div role="status" className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-ctl bg-navy px-4 py-2.5 text-[13.5px] text-white shadow-float md:bottom-6">
      {text}
    </div>
  );
}
