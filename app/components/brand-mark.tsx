import Link from "next/link";

type BrandMarkProps = {
  light?: boolean;
};

export default function BrandMark({ light = false }: BrandMarkProps) {
  return (
    <Link
      className={`inline-flex items-center gap-[11px] whitespace-nowrap font-display text-[19px] font-extrabold tracking-[-1px] ${
        light ? "text-stone-50" : "text-ink"
      }`}
      href="/"
      aria-label="Influ Market home"
    >
      <span className="grid size-[25px] rotate-[-12deg] grid-cols-2 grid-rows-2 gap-[3px]" aria-hidden="true">
        <i className={`rounded-[2px_6px_2px_6px] ${light ? "bg-stone-100" : "bg-ink"}`} />
        <i className="rounded-[2px_6px_2px_6px] bg-lime" />
        <i className="rounded-[2px_6px_2px_6px] bg-lime" />
        <i className={`rounded-[2px_6px_2px_6px] ${light ? "bg-stone-100" : "bg-ink"}`} />
      </span>
      <span>Influ <span className={light ? "text-lime" : "text-green-800"}>Market</span></span>
    </Link>
  );
}
