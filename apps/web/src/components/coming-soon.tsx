import { PageHeading } from "./page-heading";
import { Panel } from "./panel";

/** A section that is planned but not built: says so, and what it will do. */
export function ComingSoon({
  title,
  summary,
  plans,
}: {
  title: string;
  summary: string;
  plans: string[];
}) {
  return (
    <>
      <PageHeading title={title}>{summary}</PageHeading>
      <Panel>
        <p className="mb-3 font-semibold">Coming soon. It will:</p>
        <ul className="flex max-w-prose list-disc flex-col gap-2 pl-5 marker:text-gold">
          {plans.map((plan) => (
            <li key={plan}>{plan}</li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
