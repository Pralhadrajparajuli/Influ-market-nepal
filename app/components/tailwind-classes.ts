export const formControlClassName = [
  "block min-h-12 w-full rounded-xl border border-[#d8dfd1] bg-[#fbfcf8]",
  "px-3.5 py-3 text-[13px] leading-5 text-ink placeholder:text-[#a8a8a0]",
  "transition-[border-color,background-color,box-shadow] duration-150 hover:border-[#bdc9b4]",
  "focus-visible:border-[#66824a] focus-visible:bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-lime/25",
  "aria-invalid:border-[#dc8881] aria-invalid:focus-visible:ring-coral/20",
  "disabled:cursor-not-allowed disabled:bg-[#f1f2ed] disabled:text-[#77786f]",
  "read-only:cursor-not-allowed read-only:bg-[#f1f2ed] read-only:text-[#77786f]",
].join(" ");

export const formCheckboxClassName =
  "size-4 shrink-0 cursor-pointer accent-[#24553a] focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#66824a]";

export const fileInputClassName = [
  "min-w-0 text-xs text-[#5f625b]",
  "file:mr-2.5 file:rounded-lg file:border-0 file:bg-[#193322] file:px-3.5 file:py-2.5",
  "file:text-[11px] file:font-bold file:text-white file:transition-colors file:cursor-pointer",
  "file:hover:bg-[#28523a]",
].join(" ");
