import { ErrorState } from "@/components/feedback/error-state";
import { PageHeader } from "@/components/layout/page-header";
import { isDatabaseConfigured } from "@/config/env.server";
import { supportedPlatformsLabel } from "@/features/dj-sets/platforms";
import { NewSetFlow } from "@/features/set-editor/components/new-set-flow";

export default function AdminNewSetPage() {
  if (!isDatabaseConfigured()) {
    return (
      <ErrorState
        asPageTitle
        title="The database isn't connected"
        description="Set DATABASE_URL on the server to start adding sets."
      />
    );
  }

  return (
    <>
      <PageHeader
        title="Add a set"
        description={`Paste a link to a set on ${supportedPlatformsLabel}. Details and any tracklist found are loaded as suggestions for you to check.`}
      />
      <NewSetFlow />
    </>
  );
}
