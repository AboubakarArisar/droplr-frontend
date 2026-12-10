import { Link } from "react-router-dom";
import {
  CaretDownIcon,
  CursorClickIcon,
  DevicesIcon,
  LockKeyIcon,
  QrCodeIcon,
  TimerIcon,
} from "@phosphor-icons/react";
import { PrimaryActions } from "./Hero";
import { Reveal, TaglineReveal } from "./motion";
import { FileTravel } from "./FileTravel";
import { ReceiveLinkButton } from "../RoomEntry";

const SectionHeading = ({ eyebrow, title, intro }) => (
  <div className='mx-auto max-w-[680px] text-center'>
    <p className='caption-3 uppercase tracking-widest text-brand'>{eyebrow}</p>
    <h2 className='heading-4 mt-3 text-ink md:heading-3'>{title}</h2>
    {intro && <p className='body-3 mt-4 text-ink-muted'>{intro}</p>}
  </div>
);

const IconBadge = ({ icon }) => {
  const Icon = icon;
  return (
  <span className='flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand'>
    <Icon size={20} weight='bold' aria-hidden='true' />
  </span>
  );
};

const BENEFITS = [
  { icon: DevicesIcon, title: "Works between any devices", body: "iPhone to Android to a Windows laptop, in any browser. No cables, no AirDrop limits." },
  { icon: CursorClickIcon, title: "Nothing to install", body: "Open the page and drop. No account, no app store, no settings to change." },
  { icon: TimerIcon, title: "Gone in 20 minutes", body: "Files and notes are deleted from our servers when they expire. Nothing piles up." },
  { icon: LockKeyIcon, title: "Private when it matters", body: "Password files and private rooms are encrypted on your device. We can't open them." },
  { icon: QrCodeIcon, title: "A whole class in seconds", body: "Put a room's QR code on the projector and everyone joins, no location needed." },
];

export const Benefits = () => (
  <section id='benefits' className='px-6 py-24'>
    <Reveal>
      <SectionHeading eyebrow='Why Droplr' title='The quickest way to hand someone a file' />
    </Reveal>
    {/* Flex, not grid, so a short last row sits centred. */}
    <ul className='mx-auto mt-16 flex max-w-6xl flex-wrap justify-center gap-4'>
      {BENEFITS.map((benefit) => (
        <Reveal as='li' key={benefit.title} className='w-full rounded-2xl border border-edge bg-surface p-6 sm:w-[calc(50%-0.5rem)] lg:w-[calc((100%-2rem)/3)]'>
          <IconBadge icon={benefit.icon} />
          <h3 className='title-2 mt-6 text-ink'>{benefit.title}</h3>
          <p className='body-6 mt-2 text-ink-muted'>{benefit.body}</p>
        </Reveal>
      ))}
    </ul>
  </section>
);

export const Tagline = () => (
  <section aria-label='What Droplr is for' className='bg-subtle px-6 py-24 md:py-32'>
    <TaglineReveal
      lines={["The file arrives. Then it is gone.", "Nothing to clean up, nothing left behind."]}
      className='heading-4 mx-auto max-w-[760px] text-balance text-center text-ink md:heading-2'
    />
  </section>
);

const STEPS = [
  { title: "Open Droplr", body: "Allow location so we can find the people around you. Or create a room and skip location entirely." },
  { title: "Drop a file or a note", body: "People within a few hundred meters, or in your room, see it appear live." },
  { title: "They download it", body: "Twenty minutes later it is deleted for everyone. You can delete it sooner yourself." },
];

export const HowItWorks = () => (
  <section id='how' className='px-6 py-24'>
    <Reveal>
      <SectionHeading eyebrow='How it works' title='Three steps, no setup' />
    </Reveal>
    <Reveal className='mx-auto mt-16 max-w-5xl rounded-3xl border border-edge bg-surface/80 p-4 backdrop-blur md:p-8'>
      <FileTravel />
    </Reveal>
    <ol className='mx-auto mt-16 grid max-w-6xl gap-4 md:grid-cols-3'>
      {STEPS.map((step, i) => (
        <Reveal as='li' key={step.title} className='rounded-2xl border border-edge bg-surface p-6'>
          <span className='caption-3 flex h-8 w-8 items-center justify-center rounded-lg bg-raised text-ink'>{i + 1}</span>
          <h3 className='title-2 mt-6 text-ink'>{step.title}</h3>
          <p className='body-6 mt-2 text-ink-muted'>{step.body}</p>
        </Reveal>
      ))}
    </ol>
    <Reveal className='mt-8 text-center'>
      <p className='body-6 text-ink-muted'>
        No location, or teaching a class?{" "}
        <Link to='/zone' className='text-brand underline-offset-4 hover:underline'>
          Open Droplr
        </Link>{" "}
        and create a room from there.
      </p>
    </Reveal>
  </section>
);

const USE_CASES = [
  { image: "/img/use-classroom.webp", title: "Classrooms", body: "Hand out slides or collect work without a single email address." },
  { image: "/img/use-meeting.webp", title: "Meetings", body: "Share the deck with everyone at the table before the call ends." },
  { image: "/img/use-event.webp", title: "Events and meetups", body: "Pass photos and contact cards to the people you just met." },
  { image: "/img/use-devices.webp", title: "Between your own devices", body: "Phone to laptop without cables, cloud folders or messaging yourself." },
];

export const UseCases = () => (
  <section id='use-cases' className='bg-subtle px-6 py-24'>
    <Reveal>
      <SectionHeading eyebrow='Use cases' title='Made for rooms full of people' />
    </Reveal>
    <ul className='mx-auto mt-16 grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-4'>
      {USE_CASES.map((useCase) => (
        <Reveal as='li' key={useCase.title} className='overflow-hidden rounded-2xl border border-edge bg-surface'>
          <img src={useCase.image} alt='' width='800' height='600' loading='lazy' decoding='async' className='aspect-[4/3] w-full object-cover' />
          <div className='p-6 pt-5'>
          <h3 className='title-2 text-ink'>{useCase.title}</h3>
          <p className='body-6 mt-2 text-ink-muted'>{useCase.body}</p>
          </div>
        </Reveal>
      ))}
    </ul>
  </section>
);

const PRIVACY_FACTS = [
  ["What we keep", "The file or note, its size, where it was dropped (or the room code) and when it expires."],
  ["For how long", "Until it expires, 20 minutes after sharing. If a deletion ever fails, a storage rule removes the file within a day."],
  ["What we can't read", "Password files, everything in private rooms and everything sent to a receive link. They are encrypted before they leave the sender's device; we never see the password, the key or the file name."],
  ["What we never collect", "Accounts, names, emails, analytics or ads. Public drops and open rooms are readable by our server, so use a password or private room for anything sensitive."],
];

export const PrivacyFacts = () => (
  <section id='privacy' className='px-6 py-24'>
    <Reveal className='mx-auto max-w-6xl rounded-3xl border border-edge bg-surface p-6 md:p-12'>
      <div className='grid gap-12 lg:grid-cols-[1fr_1.4fr]'>
        <div>
          <p className='caption-3 uppercase tracking-widest text-brand'>Privacy</p>
          <h2 className='heading-4 mt-3 text-ink'>Built to forget</h2>
          <p className='body-3 mt-4 text-ink-muted'>Droplr only holds on to what it needs to deliver your drop, and only for as long as the drop lives.</p>
          <Link to='/privacy' className='btn btn-secondary button-sm mt-6'>
            Read the privacy page
          </Link>
          <img src='/img/privacy.webp' alt='' width='900' height='720' loading='lazy' decoding='async' className='mt-8 w-full rounded-2xl' />
        </div>
        <dl className='grid gap-6 sm:grid-cols-2'>
          {PRIVACY_FACTS.map(([term, detail]) => (
            <div key={term}>
              <dt className='title-3 text-ink'>{term}</dt>
              <dd className='body-6 mt-2 text-ink-muted'>{detail}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Reveal>
  </section>
);

const FAQS = [
  ["Is it private?", "Public drops can be seen by anyone within a few hundred meters, and by our server. For anything sensitive, set a password or use a private room: those are encrypted on your device and we can't open them."],
  ["Where do my files go?", "Into private cloud storage, reachable only through download links that last a few minutes and only work for people nearby or in your room. Each file is deleted when it expires."],
  ["Why do you need my location?", "To find the people around you. Your position is rounded to a 50 m square before it's stored with your drop, deleted when the drop expires, and never shown to anyone. Others only see a rough distance, like 150 m away."],
  ["What if location doesn't work?", "Use a room. Create one and share its QR code or link, or type a code someone gives you. Rooms need no location at all."],
  ["How big can files be?", "Up to 100 MB per file. Notes can be up to 10,000 characters."],
  ["How long do files last?", "20 minutes after they are shared. The person who shared something can delete it sooner. Rooms close an hour after they open, later while people keep sharing, and never after more than 4 hours."],
  ["Who can see a room?", "A private room is open only to people with its QR code or link, because the key is part of the link. An open room is open to anyone who has its 6 character code."],
  ["Do I need an account?", "No. There are no accounts. Only the device that shared something can delete it."],
];

// F12 on the landing page.
const RECEIVE_POINTS = [
  ["Send it anywhere", "Chat, email or a QR code. The sender needs no app, account or location."],
  ["Only you can open it", "Files are encrypted on the sender's device for your browser's key."],
  ["Gone after 20 minutes", "Each file is deleted 20 minutes after it arrives. The link lasts a day."],
];

export const ReceiveLink = () => (
  <section id='receive' className='px-6 py-24'>
    <Reveal className='mx-auto grid max-w-6xl items-center gap-10 rounded-3xl border border-edge bg-surface p-6 md:p-12 lg:grid-cols-[1.1fr_1fr]'>
      <div>
        <p className='caption-3 uppercase tracking-widest text-brand'>Receive link</p>
        <h2 className='heading-4 mt-3 text-ink md:heading-3'>Get files from anyone, anywhere</h2>
        <p className='body-4 mt-4 text-ink-muted'>
          Not in the same room? Make a link, send it, and watch files arrive on your screen as they're sent.
        </p>
        <ReceiveLinkButton className='mt-8 max-w-xs' />
        <ul className='mt-8 grid gap-4'>
          {RECEIVE_POINTS.map(([title, body]) => (
            <li key={title}>
              <h3 className='title-4 text-ink'>{title}</h3>
              <p className='body-6 mt-1 text-ink-muted'>{body}</p>
            </li>
          ))}
        </ul>
      </div>
      <img
        src='/img/receive.webp'
        alt='Files from a phone on a train, a tablet in a café and a laptop at home arriving in an inbox on one laptop'
        width='1000'
        height='800'
        loading='lazy'
        decoding='async'
        className='w-full rounded-2xl'
      />
    </Reveal>
  </section>
);

export const Faq = () => (
  <section id='faq' className='bg-subtle px-6 py-24'>
    <Reveal>
      <SectionHeading eyebrow='FAQ' title='Questions people ask first' />
    </Reveal>
    <div className='mx-auto mt-12 max-w-[680px] divide-y divide-edge rounded-2xl border border-edge bg-surface'>
      {FAQS.map(([question, answer]) => (
        <details key={question} className='group px-6'>
          <summary className='title-3 flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-ink focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden'>
            {question}
            <CaretDownIcon
              size={18}
              weight='bold'
              aria-hidden='true'
              className='shrink-0 text-ink-muted transition-transform duration-500 ease-brand group-open:rotate-180'
            />
          </summary>
          <p className='body-6 pb-5 text-ink-muted'>{answer}</p>
        </details>
      ))}
    </div>
    {/* F06 AC-8: the same questions for search engines (a data block, never executed). */}
    <script
      type='application/ld+json'
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: FAQS.map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })),
        }),
      }}
    />
  </section>
);

export const FinalCta = () => (
  <section className='px-6 py-24 md:py-32'>
    <Reveal className='mx-auto max-w-[680px] text-center'>
      <h2 className='heading-4 text-ink md:heading-3'>Got something to share?</h2>
      <p className='body-3 mt-4 text-ink-muted'>No signup, nothing to install. It takes about ten seconds.</p>
      <div className='mt-8'>
        <PrimaryActions />
      </div>
    </Reveal>
  </section>
);
