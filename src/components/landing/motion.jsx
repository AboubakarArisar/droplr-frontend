import { useEffect, useRef, useState } from "react";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Skill B7: a section rises 32px and fades in once when it enters the viewport. */
export const Reveal = ({ as = "div", className = "", children, ...rest }) => {
  const Tag = as;
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect(); // reveal once, never replay
        }
      },
      { rootMargin: "0px 0px -10% 0px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <Tag ref={ref} className={`reveal ${visible ? "is-visible" : ""} ${className}`} {...rest}>
      {children}
    </Tag>
  );
};

/**
 * Skill B11: large tagline whose words go from 30% to full colour one at a time, in reading
 * order, as each crosses a line 40% up from the bottom of the screen. `lines` is an array of
 * strings, one per meaningful line.
 */
export const TaglineReveal = ({ lines, className = "" }) => {
  const ref = useRef(null);
  const [lit, setLit] = useState(0);
  const words = lines.flatMap((line, lineIndex) =>
    line.split(" ").map((word, i) => ({ word, lineIndex, first: i === 0 }))
  );

  useEffect(() => {
    if (reducedMotion()) {
      setLit(Infinity);
      return;
    }
    const spans = [...ref.current.querySelectorAll("[data-word]")];
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number(entry.target.dataset.word);
          // Reading order: lighting a word lights everything before it too.
          setLit((current) => Math.max(current, index + 1));
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -40% 0px" }
    );
    spans.forEach((span) => observer.observe(span));
    return () => observer.disconnect();
  }, []);

  return (
    <p ref={ref} className={className}>
      <span className='sr-only'>{lines.join(" ")}</span>
      {words.map(({ word, lineIndex, first }, i) => (
        <span key={i} aria-hidden='true'>
          {first && lineIndex > 0 && <br className='hidden md:block' />}
          <span
            data-word={i}
            className={`transition-opacity duration-500 ease-brand ${i < lit ? "opacity-100" : "opacity-45"}`}
          >
            {word}
          </span>{" "}
        </span>
      ))}
    </p>
  );
};
