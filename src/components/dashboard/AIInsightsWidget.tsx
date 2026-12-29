import { Link } from "@tanstack/react-router";
import { PageSection } from "@/components/dashboard/PageSection";

export function AIInsightsWidget({
  insights = [],
  loading = false,
}: {
  insights?: string[];
  loading?: boolean;
}) {
  return (
    <PageSection title="Suggestions" className="h-full">
      {loading ? (
        <p className="text-muted-foreground">Looking at your sales and stock…</p>
      ) : insights.length === 0 ? (
        <p className="text-muted-foreground">
          Suggestions appear here once you have made a few sales.
        </p>
      ) : (
        <ul className="space-y-3">
          {insights.map((insight) => (
            <li key={insight} className="border-l-2 border-primary pl-3 leading-snug">
              {insight}
            </li>
          ))}
        </ul>
      )}
      <Link
        to="/assistant"
        className="mt-4 inline-block font-medium text-primary underline-offset-4 hover:underline"
      >
        Ask the AI assistant
      </Link>
    </PageSection>
  );
}
