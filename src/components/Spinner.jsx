import { CircleNotchIcon } from "@phosphor-icons/react";

/** Inline button loader. Sits before the label; screen readers get the label's text. */
export const Spinner = ({ size = 16 }) => (
  <CircleNotchIcon size={size} weight='bold' aria-hidden='true' className='shrink-0 animate-spin motion-reduce:animate-none' />
);

/** Spinner + label while `busy`, else the plain label. */
export const BusyLabel = ({ busy, idle, children }) =>
  busy ? (
    <span className='inline-flex items-center gap-2'>
      <Spinner />
      {children}
    </span>
  ) : (
    idle
  );
