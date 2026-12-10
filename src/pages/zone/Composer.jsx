import { useState } from "react";
import { FileIcon, GlobeIcon, LockKeyIcon, NoteIcon, UploadSimpleIcon, XIcon } from "@phosphor-icons/react";
import { MIN_PASSWORD_LENGTH } from "../../crypto";
import { BusyLabel, Spinner } from "../../components/Spinner";

const MAX_TEXT = 10000;

const Tab = ({ active, onClick, icon, children, id }) => {
  const Icon = icon;
  return (
  <button
    type='button'
    role='tab'
    id={id}
    aria-selected={active}
    onClick={onClick}
    className={`btn button-sm flex-1 py-2 ${active ? "bg-surface text-ink shadow-sm" : "text-ink-muted hover:text-ink"}`}
  >
    <Icon size={16} weight='bold' aria-hidden='true' />
    {children}
  </button>
  );
};

const Choice = ({ checked, onChange, icon, title, body, disabled }) => {
  const Icon = icon;
  return (
  <label
    className={`flex gap-3 rounded-xl border p-3 transition duration-300 ease-brand ${
      checked ? "border-brand bg-brand-soft" : "border-edge hover:bg-raised"
    } ${disabled ? "opacity-50" : ""}`}
  >
    <input type='radio' checked={checked} onChange={onChange} disabled={disabled} className='sr-only' />
    <Icon size={20} weight='bold' aria-hidden='true' className={checked ? "text-brand" : "text-ink-muted"} />
    <span>
      <span className='title-4 block text-ink'>{title}</span>
      <span className='caption-5 block text-ink-muted'>{body}</span>
    </span>
  </label>
  );
};

/**
 * F11 AC-4: one composer for files and notes. All state and actions come from Zone, so the
 * desktop card and the phone sheet show the same draft.
 */
export const Composer = ({ idPrefix, privateRoom, upload, note }) => {
  const [mode, setMode] = useState("file");
  const [dragging, setDragging] = useState(false);
  const { file, setFile, visibility, setVisibility, password, setPassword, showPassword, onGenerate, uploading, progress, stage, onUpload, onCancel, maxSizeLabel } = upload;

  const pick = (picked) => picked && setFile(picked);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setMode("file");
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        pick(e.dataTransfer.files[0]);
      }}
    >
      <div role='tablist' aria-label='What to share' className='flex gap-1 rounded-xl bg-raised p-1'>
        <Tab id={`${idPrefix}-tab-file`} active={mode === "file"} onClick={() => setMode("file")} icon={FileIcon}>File</Tab>
        <Tab id={`${idPrefix}-tab-note`} active={mode === "note"} onClick={() => setMode("note")} icon={NoteIcon}>Note</Tab>
      </div>

      {mode === "file" ? (
        <div role='tabpanel' aria-labelledby={`${idPrefix}-tab-file`} className='mt-4'>
          {file ? (
            <div className='flex items-center gap-3 rounded-xl border border-edge bg-subtle p-3'>
              <span className='flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand'>
                <FileIcon size={20} weight='bold' aria-hidden='true' />
              </span>
              <span className='min-w-0 flex-1'>
                <span className='title-4 block truncate text-ink'>{file.name}</span>
                <span className='caption-5 text-ink-muted'>{(file.size / 1024 / 1024).toFixed(2)} MB</span>
              </span>
              {!uploading && (
                <button type='button' onClick={() => setFile(null)} aria-label='Remove file' className='btn h-8 w-8 px-0 py-0 text-ink-muted hover:bg-raised hover:text-ink'>
                  <XIcon size={16} weight='bold' aria-hidden='true' />
                </button>
              )}
            </div>
          ) : (
            <label
              className={`relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition duration-300 ease-brand ${
                dragging ? "scale-[1.02] border-brand bg-brand-soft" : "border-edge hover:border-brand hover:bg-subtle"
              }`}
            >
              <input type='file' className='sr-only' onChange={(e) => pick(e.target.files[0])} />
              <span
                className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-on-brand transition-transform duration-500 ease-brand ${
                  dragging ? "-translate-y-1 scale-110" : ""
                }`}
              >
                <UploadSimpleIcon size={24} weight='bold' aria-hidden='true' />
              </span>
              <span className='title-3 mt-4 text-ink'>{dragging ? "Let go to drop it" : "Drop a file here"}</span>
              <span className='caption-2 mt-1 text-ink-muted'>or click to choose · up to {maxSizeLabel}</span>
            </label>
          )}

          {privateRoom ? (
            <p className='caption-2 mt-4 flex items-center gap-2 rounded-xl bg-emerald-500/10 p-3 text-emerald-700 dark:text-emerald-300'>
              <LockKeyIcon size={16} weight='bold' aria-hidden='true' />
              Encrypted on your device with this room's key.
            </p>
          ) : (
            <fieldset className='mt-4 grid gap-2 sm:grid-cols-2' disabled={uploading}>
              <legend className='sr-only'>Who can open it</legend>
              <Choice checked={visibility === "public"} onChange={() => setVisibility("public")} icon={GlobeIcon} title='Anyone nearby' body='Downloads instantly' />
              <Choice checked={visibility === "private"} onChange={() => setVisibility("private")} icon={LockKeyIcon} title='Password' body='Encrypted on your device' />
            </fieldset>
          )}

          {!privateRoom && visibility === "private" && (
            <div className='mt-3'>
              <label htmlFor={`${idPrefix}-password`} className='title-5 text-ink'>Password</label>
              <div className='mt-1 flex gap-2'>
                <input
                  id={`${idPrefix}-password`}
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                  autoComplete='new-password'
                  disabled={uploading}
                  className='body-6 w-full min-w-0 rounded-xl border border-edge bg-surface px-3 py-2 font-mono text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/30'
                />
                <button type='button' onClick={onGenerate} disabled={uploading} className='btn btn-secondary button-sm shrink-0'>
                  Generate
                </button>
              </div>
              <p className='caption-5 mt-2 text-ink-muted'>Share it in person. Nobody, including us, can recover it.</p>
            </div>
          )}

          {uploading && (
            <div className='mt-4' role='status'>
              <div className='caption-1 flex items-center justify-between text-ink'>
                <span className='inline-flex items-center gap-2'>
                  <Spinner />
                  {stage || "Uploading"}
                </span>
                <span className='tabular-nums text-ink-muted'>{progress}%</span>
              </div>
              <div className='mt-2 h-1.5 overflow-hidden rounded-full bg-raised'>
                <div className='h-full origin-left rounded-full bg-brand transition-transform duration-300' style={{ transform: `scaleX(${progress / 100})` }} />
              </div>
            </div>
          )}

          <div className='mt-4 flex gap-2'>
            {uploading && (
              <button type='button' onClick={onCancel} className='btn btn-secondary button-md'>
                Cancel
              </button>
            )}
            <button type='button' onClick={onUpload} disabled={!file || uploading} className='btn btn-primary button-md flex-1'>
              <BusyLabel busy={uploading} idle='Drop it nearby'>Sending</BusyLabel>
            </button>
          </div>
        </div>
      ) : (
        <div role='tabpanel' aria-labelledby={`${idPrefix}-tab-note`} className='mt-4'>
          <label htmlFor={`${idPrefix}-note`} className='sr-only'>Note</label>
          <textarea
            id={`${idPrefix}-note`}
            value={note.text}
            onChange={(e) => note.setText(e.target.value)}
            placeholder='A link, a phone number, a paragraph…'
            maxLength={MAX_TEXT}
            rows={6}
            disabled={note.sharing}
            className='body-6 w-full resize-y rounded-2xl border border-edge bg-surface p-3 text-ink outline-none transition placeholder:text-ink-muted focus:border-brand focus:ring-2 focus:ring-brand/30'
          />
          <div className='mt-2 flex items-center justify-between gap-3'>
            <span className='caption-5 tabular-nums text-ink-muted'>
              {note.text.trim().length.toLocaleString()} / {MAX_TEXT.toLocaleString()}
            </span>
            <button type='button' onClick={note.onShare} disabled={!note.text.trim() || note.sharing} className='btn btn-primary button-md'>
              <BusyLabel busy={note.sharing} idle='Share note'>Sharing</BusyLabel>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
