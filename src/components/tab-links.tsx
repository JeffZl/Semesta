import Link from "next/link";

type Props = {
  label: string;
  current: string;
  options: readonly { value: string; label: string; href: string }[];
};

/** The sections of a page, each with its own address. Wraps on narrow phones instead of scrolling. */
export function TabLinks({ label, current, options }: Props) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-x-1 border-b">
      {options.map((option) => (
        <Link
          key={option.value}
          href={option.href}
          scroll={false}
          aria-current={option.value === current ? "page" : undefined}
          className="-mb-px flex min-h-11 min-w-11 items-center border-b-2 border-transparent px-3 text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:font-medium aria-[current=page]:text-foreground"
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}
