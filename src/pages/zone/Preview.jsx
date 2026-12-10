import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowSquareOutIcon, DownloadSimpleIcon, XIcon } from "@phosphor-icons/react";
import { cleanMime, previewKind } from "./previewKind";

const TEXT_LIMIT = 200_000; // characters shown; the download has everything

/**
 * F07 AC-6: full-screen viewer for bytes already in memory (decrypted for E2E drops).
 * `item` = { name, mime, bytes } or null. Native <dialog>: focus trap and Escape come free.
 */
export const Preview = ({ item, onClose, onSave }) => {
  const ref = useRef(null);
  const [text, setText] = useState(null);
  const kind = item && previewKind(item.mime, item.name);
  // The type comes from the decrypted header or the API, never from the file's own bytes.
  // Audit C1: previewKind only returns a kind for an allowlisted exact type, so the blob can only
  // ever carry one of those (image, video, audio, PDF), never one a browser would run as a page.
  const url = useMemo(
    () => (item && kind && kind !== "text" ? URL.createObjectURL(new Blob([item.bytes], { type: cleanMime(item.mime) })) : null),
    [item, kind]
  );

  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);

  useEffect(() => {
    const dialog = ref.current;
    if (item && !dialog.open) dialog.showModal();
    if (!item && dialog.open) dialog.close();
    setText(item && kind === "text" ? new TextDecoder().decode(item.bytes.slice(0, TEXT_LIMIT * 4)).slice(0, TEXT_LIMIT) : null);
  }, [item, kind]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={item ? `Preview of ${item.name}` : "Preview"}
      className='m-auto h-[100dvh] max-h-none w-screen max-w-none bg-black/95 p-0 text-white backdrop:bg-black/80'
    >
      {item && (
        <div className='flex h-full flex-col'>
          <div className='flex items-center gap-2 p-3'>
            <p className='title-4 min-w-0 flex-1 truncate'>{item.name}</p>
            <button type='button' onClick={onSave} className='btn button-sm bg-white/10 text-white hover:bg-white/20'>
              <DownloadSimpleIcon size={16} weight='bold' aria-hidden='true' />
              Download
            </button>
            <button type='button' onClick={onClose} aria-label='Close preview' className='btn h-9 w-9 px-0 py-0 text-white hover:bg-white/10'>
              <XIcon size={18} weight='bold' aria-hidden='true' />
            </button>
          </div>

          <div className='flex min-h-0 flex-1 items-center justify-center p-3 pt-0'>
            {kind === "image" && <img src={url} alt={item.name} className='max-h-full max-w-full rounded-lg object-contain' />}
            {kind === "video" && <video src={url} controls autoPlay playsInline className='max-h-full max-w-full rounded-lg' />}
            {kind === "audio" && <audio src={url} controls autoPlay className='w-full max-w-md' />}
            {kind === "text" && (
              <pre className='body-6 h-full w-full max-w-3xl overflow-auto whitespace-pre-wrap break-words rounded-lg bg-white/5 p-4 font-mono'>
                {text}
              </pre>
            )}
            {kind === "pdf" && (
              <div className='text-center'>
                <p className='body-6 text-white/70'>PDFs open in your browser's own viewer.</p>
                {/* A click, so popup blockers allow it. The blob URL lives until the viewer closes. */}
                <a href={url} target='_blank' rel='noopener noreferrer' className='btn btn-primary button-md mt-4'>
                  <ArrowSquareOutIcon size={18} weight='bold' aria-hidden='true' />
                  Open PDF
                </a>
              </div>
            )}
            {!kind && (
              <div className='text-center'>
                <p className='title-3'>No preview for this type</p>
                <p className='body-6 mt-2 text-white/70'>Download it to open it with an app on your device.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
};
