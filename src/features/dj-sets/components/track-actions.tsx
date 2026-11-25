"use client";

import { Ellipsis, Link2, Plus, Search, X } from "lucide-react";
import { startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import { addMediaLinkAction, type FormState } from "@/app/account/actions";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { mediaPlatformNames, MEDIA_PLATFORMS } from "@/features/tracks/media-links";

type Props = {
  setId: string;
  position: number;
  /** Set page path, for "Copy link to this position" and the sign-in return address. */
  setPath: string;
  trackLabel: string;
  signedIn: boolean;
  /** Verified rows only: they have a track to attach the link to. */
  canAddLink: boolean;
  search: { name: string; url: string }[];
};

/** Per-row menu: copy a link to the row, find the track elsewhere, add a media link. */
export function TrackActions(props: Props) {
  const { position, setPath, trackLabel, search, canAddLink } = props;
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === "Escape"
          : !menuRef.current?.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const copyLink = async () => {
    const url = `${window.location.origin}${setPath}#t${position}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied("Link copied.");
    } catch {
      setCopied(url);
    }
  };

  return (
    <div ref={menuRef} className="relative inline-block">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`More for track ${position}`}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        className="size-8"
      >
        <Ellipsis aria-hidden="true" />
      </Button>
      {open ? (
        <div
          id={menuId}
          className="absolute right-0 z-20 mt-1 w-64 overflow-hidden rounded-xl border border-border bg-card text-sm shadow-lg"
        >
          <p className="border-b border-border px-4 py-2 text-xs text-muted-foreground">
            {trackLabel}
          </p>
          <button
            type="button"
            className="flex w-full items-center gap-2 px-4 py-2.5 text-left hover:bg-muted"
            onClick={copyLink}
          >
            <Link2 className="size-4" aria-hidden="true" /> Copy link to this position
          </button>
          {copied ? (
            <p role="status" className="px-4 pb-2 text-xs break-all text-muted-foreground">
              {copied}
            </p>
          ) : null}
          {canAddLink ? (
            <button
              type="button"
              className="flex w-full items-center gap-2 px-4 py-2.5 text-left hover:bg-muted"
              onClick={() => {
                setOpen(false);
                dialogRef.current?.showModal();
              }}
            >
              <Plus className="size-4" aria-hidden="true" /> Add a media link
            </button>
          ) : null}
          {search.length > 0 ? (
            <div className="border-t border-border">
              <p className="flex items-center gap-2 px-4 pt-2.5 pb-1 text-xs font-semibold">
                <Search className="size-3.5" aria-hidden="true" /> Find this track on
              </p>
              <ul className="flex flex-wrap gap-1.5 px-4 pt-1 pb-3">
                {search.map((s) => (
                  <li key={s.name}>
                    <a
                      href={s.url}
                      target="_blank"
                      rel="nofollow noopener noreferrer"
                      className="inline-flex rounded-full border border-input px-2.5 py-1 text-xs font-semibold hover:border-primary hover:text-primary"
                    >
                      {s.name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
      {canAddLink ? <MediaLinkDialog dialogRef={dialogRef} {...props} /> : null}
    </div>
  );
}

function MediaLinkDialog({
  dialogRef,
  setId,
  position,
  setPath,
  trackLabel,
  signedIn,
}: Props & { dialogRef: React.RefObject<HTMLDialogElement | null> }) {
  const id = useId();
  const [state, action, pending] = useActionState<FormState, FormData>(addMediaLinkAction, null);
  const close = () => dialogRef.current?.close();
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${id}-title`}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-border bg-card p-0 text-foreground backdrop:bg-black/50"
    >
      <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
        <div>
          <h2 id={`${id}-title`} className="text-lg font-bold">
            Add a media link
          </h2>
          <p className="text-sm text-muted-foreground">{trackLabel}</p>
        </div>
        <Button type="button" variant="ghost" size="icon" aria-label="Close" onClick={close}>
          <X aria-hidden="true" />
        </Button>
      </div>
      <div className="px-5 py-4">
        {!signedIn ? (
          <p className="text-sm">
            <a
              href={`/sign-in?next=${encodeURIComponent(`${setPath}#t${position}`)}`}
              className="font-semibold text-primary underline"
            >
              Sign in
            </a>{" "}
            to add a link. A moderator checks every link before it shows.
          </p>
        ) : state?.ok ? (
          <p role="status" className="text-sm">
            {state.message}
          </p>
        ) : (
          <form
            action={action}
            onSubmit={(event) => {
              // Keep the typed link when the server answers with a message.
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              startTransition(() => action(data));
            }}
            className="space-y-3"
            noValidate
          >
            <input type="hidden" name="setId" value={setId} />
            <input type="hidden" name="position" value={position} />
            <label htmlFor={`${id}-url`} className="text-sm font-semibold">
              Link to the track
            </label>
            <Input
              id={`${id}-url`}
              name="url"
              type="url"
              inputMode="url"
              placeholder="https://"
              maxLength={500}
              aria-invalid={state && !state.ok ? true : undefined}
              aria-describedby={`${id}-hint`}
            />
            <p id={`${id}-hint`} className="text-xs text-muted-foreground">
              From {MEDIA_PLATFORMS.map((p) => mediaPlatformNames[p]).join(", ")}. Shown after a
              moderator checks it.
            </p>
            {state && !state.ok ? <FormMessage tone="error">{state.message}</FormMessage> : null}
            <div className="flex gap-2 pt-1">
              <Button type="submit" disabled={pending}>
                Add link
              </Button>
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
