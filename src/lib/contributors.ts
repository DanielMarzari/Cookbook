import { getDb } from '@/lib/db';

/**
 * Whose sent-back versions you are choosing to look at.
 *
 * Hiding is a view setting, not a deletion and not a rejection. The branch
 * stays exactly where it is, attached to the same recipe, and unhiding brings
 * it straight back — nothing is lost in between, which is what makes the
 * switch safe to flip on a whim.
 *
 * Note which way round this runs: it filters what the VIEWER sees, and does
 * nothing to what the sender sees in their own library. Their copy is theirs;
 * this only governs your side of the exchange.
 */

export interface Contributor {
  id: string;
  username: string;
  display_name: string;
  role: string;
  /** Versions this person has sent the viewer. */
  sent: number;
  /** True when the viewer has their contributions hidden. */
  hidden: boolean;
}

/**
 * Everyone who has sent the viewer a version, with how many and whether the
 * viewer is currently showing them.
 *
 * People who have sent nothing are listed too, with a count of zero, so the
 * setting is visible before the first version arrives rather than appearing
 * out of nowhere when it does.
 */
export function listContributors(viewerId: string): Contributor[] {
  return getDb()
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.role,
              (SELECT COUNT(*) FROM recipes r
                WHERE r.owner_id = @viewer AND r.contributed_by = u.id) AS sent,
              EXISTS (SELECT 1 FROM hidden_contributors h
                       WHERE h.viewer_id = @viewer AND h.contributor_id = u.id) AS hidden
         FROM users u
        WHERE u.id <> @viewer
        ORDER BY sent DESC, u.display_name COLLATE NOCASE`
    )
    .all({ viewer: viewerId })
    .map((r) => {
      const row = r as Record<string, unknown>;
      return {
        id: String(row.id),
        username: String(row.username),
        display_name: String(row.display_name),
        role: String(row.role),
        sent: Number(row.sent),
        hidden: !!Number(row.hidden),
      };
    });
}

export function setContributorHidden(viewerId: string, contributorId: string, hidden: boolean): void {
  const db = getDb();
  if (hidden) {
    db.prepare(
      `INSERT OR IGNORE INTO hidden_contributors (viewer_id, contributor_id, hidden_at)
       VALUES (?, ?, ?)`
    ).run(viewerId, contributorId, new Date().toISOString());
  } else {
    db.prepare('DELETE FROM hidden_contributors WHERE viewer_id = ? AND contributor_id = ?').run(
      viewerId,
      contributorId
    );
  }
}

export function hiddenContributorIds(viewerId: string): string[] {
  return (
    getDb()
      .prepare('SELECT contributor_id FROM hidden_contributors WHERE viewer_id = ?')
      .all(viewerId) as { contributor_id: string }[]
  ).map((r) => r.contributor_id);
}

/**
 * A SQL fragment that drops hidden people's versions, plus the values it
 * needs.
 *
 * Handed back together rather than as a bare string, because a condition whose
 * placeholders you have to remember to bind separately is a condition someone
 * will eventually bind wrong. `alias` is the recipes table's alias in the
 * query being built.
 *
 * Returns an empty clause when nothing is hidden, so the common case costs
 * nothing at all.
 */
export function visibleRecipesClause(
  viewerId: string,
  alias = 'r'
): { clause: string; params: string[] } {
  const hidden = hiddenContributorIds(viewerId);
  if (hidden.length === 0) return { clause: '', params: [] };
  return {
    clause: ` AND (${alias}.contributed_by IS NULL OR ${alias}.contributed_by NOT IN (${hidden
      .map(() => '?')
      .join(',')}))`,
    params: hidden,
  };
}

/** The same test, for one recipe already in hand. */
export function isHiddenFromViewer(viewerId: string, contributedBy: string | null): boolean {
  if (!contributedBy) return false;
  return hiddenContributorIds(viewerId).includes(contributedBy);
}
