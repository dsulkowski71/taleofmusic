import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  check,
  foreignKey,
  index,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { timestamps } from "./columns";
import { aliasType, entityKind, matchStatus } from "./enums";

/**
 * Canonical entity registry. Every artist, track, festival, edition, event, venue
 * and DJ set has exactly one row here; the domain table shares its id.
 * A duplicate is never deleted — it points to the record it was merged into.
 */
export const entities = pgTable(
  "entities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: entityKind("kind").notNull(),
    mergedIntoId: uuid("merged_into_id").references((): AnyPgColumn => entities.id, {
      onDelete: "restrict",
    }),
    ...timestamps,
  },
  (t) => [
    unique("entities_id_kind_unique").on(t.id, t.kind),
    check(
      "entities_not_merged_into_self",
      sql`${t.mergedIntoId} IS NULL OR ${t.mergedIntoId} <> ${t.id}`,
    ),
    index("entities_kind_idx").on(t.kind),
    index("entities_merged_into_idx").on(t.mergedIntoId),
  ],
);

/** Other names of an entity (alternate spellings, former names, source titles). */
export const aliases = pgTable(
  "aliases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    entityId: uuid("entity_id")
      .notNull()
      .references(() => entities.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 300 }).notNull(),
    /** Lowercase, without diacritics or punctuation — see normalizeName(). */
    nameNormalized: varchar("name_normalized", { length: 300 }).notNull(),
    type: aliasType("type").notNull().default("alternate_name"),
    /** Where the alias was seen (e.g. a source URL); free text, optional. */
    source: text("source"),
    ...timestamps,
  },
  (t) => [
    unique("aliases_entity_name_unique").on(t.entityId, t.nameNormalized),
    index("aliases_name_normalized_idx").on(t.nameNormalized),
    check("aliases_name_not_blank", sql`length(trim(${t.name})) > 0`),
  ],
);

/**
 * Possible duplicates found by entity resolution, waiting for a human decision.
 * `subjectId` is the new/incoming record, `candidateId` the existing one it may duplicate.
 */
export const matchCandidates = pgTable(
  "match_candidates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: entityKind("kind").notNull(),
    subjectId: uuid("subject_id").notNull(),
    candidateId: uuid("candidate_id").notNull(),
    /** Similarity 0–1 computed by the resolver. Informational only. */
    score: numeric("score", { precision: 4, scale: 3 }).notNull(),
    /** Why the pair was flagged (matched alias, similar name, same source…). */
    evidence: jsonb("evidence")
      .notNull()
      .default(sql`'{}'::jsonb`),
    status: matchStatus("status").notNull().default("pending"),
    reviewNote: text("review_note"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    // Both sides must be entities of the declared kind.
    foreignKey({
      name: "match_candidates_subject_fk",
      columns: [t.subjectId, t.kind],
      foreignColumns: [entities.id, entities.kind],
    }).onDelete("cascade"),
    foreignKey({
      name: "match_candidates_candidate_fk",
      columns: [t.candidateId, t.kind],
      foreignColumns: [entities.id, entities.kind],
    }).onDelete("cascade"),
    unique("match_candidates_pair_unique").on(t.subjectId, t.candidateId),
    check("match_candidates_distinct", sql`${t.subjectId} <> ${t.candidateId}`),
    check("match_candidates_score_range", sql`${t.score} >= 0 AND ${t.score} <= 1`),
    check(
      "match_candidates_reviewed_when_decided",
      sql`(${t.status} = 'pending') = (${t.reviewedAt} IS NULL)`,
    ),
    index("match_candidates_status_idx").on(t.status, t.kind),
  ],
);

/** Audit log of merges. A merge is always an explicit, recorded decision. */
export const entityMerges = pgTable(
  "entity_merges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: entityKind("kind").notNull(),
    sourceId: uuid("source_id").notNull(),
    targetId: uuid("target_id").notNull(),
    matchCandidateId: uuid("match_candidate_id").references(() => matchCandidates.id, {
      onDelete: "set null",
    }),
    reason: text("reason").notNull(),
    mergedAt: timestamp("merged_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "entity_merges_source_fk",
      columns: [t.sourceId, t.kind],
      foreignColumns: [entities.id, entities.kind],
    }).onDelete("restrict"),
    foreignKey({
      name: "entity_merges_target_fk",
      columns: [t.targetId, t.kind],
      foreignColumns: [entities.id, entities.kind],
    }).onDelete("restrict"),
    check("entity_merges_distinct", sql`${t.sourceId} <> ${t.targetId}`),
    check("entity_merges_reason_not_blank", sql`length(trim(${t.reason})) > 0`),
  ],
);

/** Old slugs that must answer with a 301 redirect to the entity's current page. */
export const slugRedirects = pgTable(
  "slug_redirects",
  {
    kind: entityKind("kind").notNull(),
    oldSlug: varchar("old_slug", { length: 160 }).notNull(),
    entityId: uuid("entity_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: "slug_redirects_pk", columns: [t.kind, t.oldSlug] }),
    foreignKey({
      name: "slug_redirects_entity_fk",
      columns: [t.entityId, t.kind],
      foreignColumns: [entities.id, entities.kind],
    }).onDelete("cascade"),
  ],
);

type EntityKind = (typeof entityKind.enumValues)[number];

/** Column that pins a domain table row to one entity kind (paired with `entityKindConstraints`). */
export const entityKindColumn = (kind: EntityKind) =>
  entityKind("entity_kind").notNull().default(kind);

/**
 * Guarantees that a domain row (e.g. an artist) is backed by a registry entity of the same kind.
 * Deleting the entity deletes the row.
 */
export const entityKindConstraints = (
  tableName: string,
  kind: EntityKind,
  t: { id: AnyPgColumn; entityKind: AnyPgColumn },
) => [
  check(`${tableName}_entity_kind_fixed`, sql`${t.entityKind} = ${sql.raw(`'${kind}'`)}`),
  foreignKey({
    name: `${tableName}_entity_fk`,
    columns: [t.id, t.entityKind],
    foreignColumns: [entities.id, entities.kind],
  }).onDelete("cascade"),
];
