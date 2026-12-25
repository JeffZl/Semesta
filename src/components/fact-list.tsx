type Fact = { key: string; label: string; value: React.ReactNode };

/** Labels and values, for the public pages where someone compares them with a paper or a card. */
export function FactList({ facts }: { facts: readonly Fact[] }) {
  return (
    <dl className="divide-y border-y">
      {facts.map(({ key, label, value }) => (
        <div key={key} className="flex flex-col gap-1 py-3 md:flex-row md:gap-6">
          <dt className="text-muted-foreground md:w-40 md:shrink-0">{label}</dt>
          <dd className="min-w-0 font-medium [overflow-wrap:anywhere] tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
