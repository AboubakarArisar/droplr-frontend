import { config } from "../../config";

/** F11 AC-3: circular countdown around a drop's icon; amber under 5 min, red under 1 min. */
export const ExpiryRing = ({ remaining, children }) => {
  const left = Math.max(0, Math.min(1, remaining / config.expiryTime));
  const tone = remaining < 60_000 ? "stroke-red-500" : remaining < 300_000 ? "stroke-amber-500" : "stroke-brand";
  return (
    <span className='relative flex h-12 w-12 shrink-0 items-center justify-center'>
      <svg viewBox='0 0 48 48' aria-hidden='true' className='absolute inset-0 -rotate-90'>
        <circle cx='24' cy='24' r='22' className='fill-none stroke-edge' strokeWidth='3' />
        <circle
          cx='24'
          cy='24'
          r='22'
          pathLength='1'
          strokeDasharray='1'
          strokeDashoffset={1 - left}
          strokeLinecap='round'
          strokeWidth='3'
          className={`fill-none ${tone} transition-[stroke-dashoffset] duration-1000 ease-linear`}
        />
      </svg>
      {children}
    </span>
  );
};
