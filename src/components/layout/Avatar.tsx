export function Avatar({ text, size = 36 }: { text: string; size?: number }) {
  return (
    <span className="grid flex-none place-items-center rounded-full bg-gradient-to-br from-gold-light to-gold font-bold text-navy"
      style={{ width: size, height: size, fontSize: size * 0.39 }}>
      {text.charAt(0)}
    </span>
  );
}
