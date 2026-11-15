import { type ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type ChartCardProps = {
  title: string;
  description: string;
  chart: ReactNode;
  /** Same data as an accessible table, collapsed under the chart. */
  table: ReactNode;
};

/**
 * Every chart ships with a table view: screen readers, keyboard users and anyone who wants
 * exact numbers get the data without relying on bar lengths or hover.
 */
export function ChartCard({ title, description, chart, table }: ChartCardProps) {
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        <div aria-hidden className="flex-1">
          {chart}
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
            Show as table
          </summary>
          <div className="mt-2">{table}</div>
        </details>
      </CardContent>
    </Card>
  );
}

export function DataTable({
  caption,
  headers,
  rows,
}: {
  caption: string;
  headers: readonly [string, string];
  rows: ReadonlyArray<readonly [string, string]>;
}) {
  return (
    <table className="w-full text-left text-xs">
      <caption className="sr-only">{caption}</caption>
      <thead className="text-muted-foreground">
        <tr className="border-b">
          <th scope="col" className="py-1.5 font-medium">
            {headers[0]}
          </th>
          <th scope="col" className="py-1.5 text-right font-medium">
            {headers[1]}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label} className="border-b last:border-0">
            <th scope="row" className="py-1.5 font-normal">
              {label}
            </th>
            <td className="py-1.5 text-right tabular-nums">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
