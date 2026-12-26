const SCALE = [1, 2, 3, 4, 5] as const;

type Props = {
  name: string;
  label: string;
  /** What the lowest and the highest answer mean, for screen readers. */
  lowest: string;
  highest: string;
};

/** One statement with an answer from 1 to 5. Built on radio buttons, so arrow keys work. */
export function ScaleField({ name, label, lowest, highest }: Props) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 font-medium">{label}</legend>
      <div className="grid max-w-80 grid-cols-5 rounded-md border bg-surface">
        {SCALE.map((value) => (
          <label
            key={value}
            className="relative flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md text-muted-foreground tabular-nums transition-colors duration-150 hover:text-foreground has-checked:bg-primary has-checked:font-medium has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
          >
            <input
              type="radio"
              name={name}
              value={value}
              aria-label={value === 1 ? lowest : value === 5 ? highest : String(value)}
              className="absolute inset-0 cursor-pointer appearance-none rounded-md outline-none"
            />
            {value}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
