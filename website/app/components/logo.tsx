/** The "mddog" wordmark. The home navbar and the docs sidebar both render this. */
export function Logo() {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="font-sans text-[15px] font-bold">
        md<span className="text-(--mddog-grey)">dog</span>
      </span>
    </span>
  );
}
