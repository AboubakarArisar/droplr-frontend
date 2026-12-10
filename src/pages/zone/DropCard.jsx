import { useState } from "react";
import {
  CheckIcon,
  CopyIcon,
  DownloadSimpleIcon,
  EyeIcon,
  FileAudioIcon,
  FileCodeIcon,
  FileIcon,
  FileImageIcon,
  FilePdfIcon,
  FileTextIcon,
  FileVideoIcon,
  FileZipIcon,
  GlobeIcon,
  LockKeyIcon,
  NoteIcon,
  PushPinIcon,
  TrashIcon,
  UsersIcon,
} from "@phosphor-icons/react";
import { BusyLabel } from "../../components/Spinner";
import { ExpiryRing } from "./ExpiryRing";
import { previewKind } from "./previewKind";
import { linkify } from "../../linkify";

const formatRemaining = (ms) => {
  if (ms <= 0) return "Expired";
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
};

const ICONS = [
  [/^(jpe?g|png|gif|webp|heic|avif|bmp)$/, FileImageIcon],
  [/^pdf$/, FilePdfIcon],
  [/^(mp4|mov|webm|mkv|avi)$/, FileVideoIcon],
  [/^(mp3|wav|m4a|ogg|flac)$/, FileAudioIcon],
  [/^(zip|rar|7z|tar|gz)$/, FileZipIcon],
  [/^(js|ts|jsx|py|java|c|cpp|html|css|json)$/, FileCodeIcon],
  [/^(txt|md|doc|docx|rtf|odt)$/, FileTextIcon],
];

const iconFor = (drop) => {
  if (drop.kind === "text") return NoteIcon;
  if (drop.visibility !== "public") return LockKeyIcon;
  const extension = drop.filename.split(".").pop().toLowerCase();
  return ICONS.find(([pattern]) => pattern.test(extension))?.[1] ?? FileIcon;
};

const BADGES = {
  public: { icon: GlobeIcon, label: "Anyone nearby", tone: "bg-raised text-ink-muted" },
  private: { icon: LockKeyIcon, label: "Password", tone: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  room: { icon: UsersIcon, label: "Room key", tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  inbox: { icon: LockKeyIcon, label: "Sealed for you", tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
};

const Meta = ({ children }) => <span className='caption-5 text-ink-muted'>{children}</span>;

/** One drop in the feed. `drop.fresh` plays the arrival animation; `drop.leaving` fades it out. */
export const DropCard = ({ drop, distanceLabel, sizeLabel, mine, host = false, pinned = false, busy, deleting, onDownload, onPreview, onDelete, onPin }) => {
  const [copied, setCopied] = useState(false);
  const Icon = iconFor(drop);
  const badge = BADGES[drop.visibility] ?? BADGES.public;
  const BadgeIcon = badge.icon;
  const expired = drop.remainingTime <= 0;
  // Encrypted files hide their type until opened, so they always offer a preview (F07 AC-6).
  const canPreview = drop.kind === "file" && (drop.visibility !== "public" || previewKind(drop.mime, drop.filename));

  const copy = async () => {
    await navigator.clipboard.writeText(drop.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <li
      className={`rounded-2xl border bg-surface p-4 transition duration-500 ease-brand ${pinned ? "border-brand ring-1 ring-brand/30" : "border-edge"} ${
        drop.fresh ? "animate-drop-in" : ""
      } ${drop.leaving ? "scale-95 opacity-0" : ""}`}
    >
      <div className='flex flex-wrap items-start gap-3 xl:flex-nowrap'>
        <ExpiryRing remaining={drop.remainingTime}>
          {drop.thumbUrl ? (
            <img src={drop.thumbUrl} alt='' className='h-9 w-9 rounded-full object-cover' />
          ) : (
            <Icon size={20} weight='bold' aria-hidden='true' className={drop.kind === "text" ? "text-emerald-600 dark:text-emerald-400" : "text-brand"} />
          )}
        </ExpiryRing>

        <div className='min-w-0 flex-1'>
          {drop.kind === "text" ? (
            <p className='body-6 max-h-48 overflow-y-auto whitespace-pre-wrap break-words text-ink'>
              {linkify(drop.content).map((part, i) =>
                part.href ? (
                  <a key={i} href={part.href} target='_blank' rel='noopener noreferrer nofollow' className='text-brand underline underline-offset-2 hover:no-underline'>
                    {part.href}
                  </a>
                ) : (
                  part.text
                )
              )}
            </p>
          ) : (
            <p className='title-4 break-all text-ink'>{drop.filename}</p>
          )}
          <div className='mt-2 flex flex-wrap items-center gap-x-3 gap-y-1'>
            {pinned && (
              <span className='caption-3 inline-flex items-center gap-1 text-brand'>
                <PushPinIcon size={12} weight='fill' aria-hidden='true' />
                Pinned
              </span>
            )}
            {drop.kind === "file" && (
              <span className={`caption-4 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 ${badge.tone}`}>
                <BadgeIcon size={12} weight='bold' aria-hidden='true' />
                {badge.label}
              </span>
            )}
            <Meta>{distanceLabel}</Meta>
            {drop.kind === "file" && <Meta>{sizeLabel}</Meta>}
            <Meta>
              <span className='sr-only'>Time left </span>
              <span className='tabular-nums'>{formatRemaining(drop.remainingTime)}</span>
            </Meta>
            {mine && <span className='caption-3 text-brand'>Yours</span>}
            {drop.downloads !== undefined && (
              <Meta>
                {drop.downloads} download{drop.downloads === 1 ? "" : "s"}
              </Meta>
            )}
          </div>
        </div>

      <div className='flex w-full shrink-0 justify-end gap-2 xl:w-auto xl:self-center'>
        {onPin && (
          <button
            type='button'
            onClick={onPin}
            aria-pressed={pinned}
            className='btn button-sm text-ink-muted hover:bg-raised hover:text-ink'
          >
            <PushPinIcon size={16} weight={pinned ? "fill" : "bold"} aria-hidden='true' />
            {pinned ? "Unpin" : "Pin"}
          </button>
        )}
        {(mine || host) && (
          <button
            type='button'
            onClick={onDelete}
            disabled={deleting}
            className='btn button-sm text-ink-muted hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400'
          >
            <BusyLabel busy={deleting} idle={<><TrashIcon size={16} weight='bold' aria-hidden='true' />Delete</>}>Deleting</BusyLabel>
          </button>
        )}
        {drop.kind === "text" ? (
          <button type='button' onClick={copy} className='btn btn-secondary button-sm'>
            {copied ? <CheckIcon size={16} weight='bold' aria-hidden='true' /> : <CopyIcon size={16} weight='bold' aria-hidden='true' />}
            {copied ? "Copied" : "Copy"}
          </button>
        ) : (
          <>
          {canPreview && (
            <button type='button' onClick={onPreview} disabled={busy || expired} className='btn btn-secondary button-sm'>
              <EyeIcon size={16} weight='bold' aria-hidden='true' />
              Preview
            </button>
          )}
          <button type='button' onClick={onDownload} disabled={busy || expired} className='btn btn-primary button-sm'>
            <BusyLabel
              busy={busy}
              idle={<><DownloadSimpleIcon size={16} weight='bold' aria-hidden='true' />{drop.visibility === "private" ? "Unlock and download" : "Download"}</>}
            >
              {drop.visibility === "public" ? "Loading" : "Decrypting"}
            </BusyLabel>
          </button>
          </>
        )}
      </div>
      </div>
    </li>
  );
};
