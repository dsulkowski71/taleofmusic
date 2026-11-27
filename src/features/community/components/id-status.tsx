/**
 * Where an unnamed track stands: Open (nobody has named it), Suggested (names wait for an
 * editor). Solved IDs leave the lists and show under "Just identified".
 */
export function IdStatus({ suggestions }: { suggestions: number }) {
  return suggestions > 0 ? (
    <span
      title={`${suggestions} ${suggestions === 1 ? "name" : "names"} suggested, waiting for an editor`}
      className="tabular shrink-0 rounded-full bg-yellow-300 px-2.5 py-0.5 text-xs font-bold text-black"
    >
      Suggested · {suggestions}
    </span>
  ) : (
    <span className="shrink-0 rounded-full border border-black px-2.5 py-0.5 text-xs font-bold text-black">
      Open
    </span>
  );
}
