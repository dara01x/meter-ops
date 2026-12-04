/** A round photo, or the first letter of the name on a gold disc. */
export function Avatar({ text, url, size = 36 }: { text: string; url?: string | null; size?: number }) {
  if (url) return <img src={url} alt="" className="flex-none rounded-full object-cover" style={{ width: size, height: size }} />;
  return (
    <span className="grid flex-none place-items-center rounded-full bg-gradient-to-br from-gold-light to-gold font-bold text-navy"
      style={{ width: size, height: size, fontSize: size * 0.39 }}>
      {text.charAt(0)}
    </span>
  );
}
