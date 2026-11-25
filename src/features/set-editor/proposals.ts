import type { EditorEntry } from "./schema";
import { formatTimestamp } from "./timestamps";
import type { TrackProposal } from "./tracklist-parser";

/** Proposals → editor rows. Nothing becomes confirmed: rows stay proposals or IDs. */
export function proposalsToEntries(proposals: readonly TrackProposal[]): EditorEntry[] {
  return proposals.map((proposal) => ({
    timestamp: proposal.startSeconds === null ? "" : formatTimestamp(proposal.startSeconds),
    artist: proposal.artist ?? "",
    title: proposal.title ?? "",
    version: proposal.version ?? "",
    isId: proposal.identification === "unidentified",
    // Imported rows are never verified automatically.
    verified: false,
    raw: proposal.raw.slice(0, 300),
  }));
}
