export function Avatar({ text }: { text: string }) {
  return (
    <span className="grid h-[30px] w-[30px] flex-none place-items-center rounded-full bg-gold-100 text-[13px] font-bold text-gold-700">
      {text.charAt(0)}
    </span>
  );
}
