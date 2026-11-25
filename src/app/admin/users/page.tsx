import { desc, sql } from "drizzle-orm";
import { ErrorState } from "@/components/feedback/error-state";
import { PageHeader } from "@/components/layout/page-header";
import { isDatabaseConfigured } from "@/config/env.server";
import { MemberAccess } from "@/features/community/components/member-access";
import { requireAdmin } from "@/server/admin/require-admin";
import { getDb } from "@/server/db/client";
import { users } from "@/server/db/schema";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  await requireAdmin();
  if (!isDatabaseConfigured()) {
    return (
      <ErrorState
        asPageTitle
        title="The database isn't connected"
        description="Set DATABASE_URL on the server."
      />
    );
  }
  const members = await getDb()
    .select({
      id: users.id,
      displayName: users.displayName,
      email: users.email,
      role: users.role,
      status: users.status,
      submissions:
        sql<number>`(SELECT COUNT(*) FROM submissions s WHERE s.user_id = "users"."id")`.mapWith(
          Number,
        ),
      accepted:
        sql<number>`(SELECT COUNT(*) FROM submissions s WHERE s.user_id = "users"."id" AND s.status = 'accepted')`.mapWith(
          Number,
        ),
    })
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(500);

  return (
    <>
      <PageHeader
        title="Members"
        description="Give trusted members the moderator role. Blocking signs a member out and stops their suggestions."
      />
      <table className="mt-8 w-full text-left text-sm">
        <caption className="sr-only">Members</caption>
        <thead className="border-b border-border text-muted-foreground">
          <tr>
            <th scope="col" className="py-3 pr-4 font-medium">
              Member
            </th>
            <th scope="col" className="py-3 pr-4 font-medium">
              Suggestions (accepted)
            </th>
            <th scope="col" className="py-3 font-medium">
              Access
            </th>
          </tr>
        </thead>
        <tbody>
          {members.map((m) => (
            <tr key={m.id} className="border-b border-border align-top">
              <td className="py-3 pr-4">
                <span className="font-semibold">{m.displayName}</span>
                <span className="block text-muted-foreground">{m.email}</span>
              </td>
              <td className="tabular py-3 pr-4">
                {m.submissions} ({m.accepted})
              </td>
              <td className="py-3">
                <MemberAccess userId={m.id} name={m.displayName} role={m.role} status={m.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
