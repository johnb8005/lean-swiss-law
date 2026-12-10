import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { num } from "@/lib/utils";

/** Render a long list in steps so a 1,500-article act stays responsive. */
export function More<T>({
  items,
  step = 30,
  render,
  wrap,
}: {
  items: T[];
  step?: number;
  render: (item: T, index: number) => ReactNode;
  wrap: (children: ReactNode) => ReactNode;
}) {
  const [shown, setShown] = useState(step);
  const visible = items.slice(0, shown);
  return (
    <>
      {wrap(visible.map(render))}
      {items.length > shown && (
        <div>
          <Button variant="outline" onClick={() => setShown(shown + step * 2)}>
            Show more ({num(items.length - shown)} left)
          </Button>
        </div>
      )}
    </>
  );
}
