import { Link } from "react-router-dom";

// F06 AC-11 / F10 AC-14: what we store, for how long, what is encrypted, and the limits.
const SECTIONS = [
  {
    title: "What we store",
    items: [
      "The file or note you share. For password files and private rooms we only store the encrypted bytes.",
      "Its size and when it expires.",
      "Where it was dropped: your position rounded to a 50 m square for nearby drops, or the room code for rooms. Other people only ever see a rough distance, in 50 m steps.",
      "A scrambled fingerprint (a hash) of the delete token your device keeps, so only your device can delete what you shared.",
    ],
  },
  {
    title: "How long we keep it",
    items: [
      "Every file and note is deleted 20 minutes after it is shared, or sooner if you delete it.",
      "Rooms close an hour after they open, later while people keep sharing, and never after more than 4 hours. Closing a room deletes everything in it.",
      "If a deletion ever fails, a rule on our storage removes any file within a day as a safety net.",
    ],
  },
  {
    title: "What is encrypted on your device",
    items: [
      "Password files: your browser encrypts the file and its name with your password before upload. We never see the password.",
      "Private rooms: everything shared in the room is encrypted with a key that lives only in the room's link, after the # sign. Browsers never send that part to a server.",
      "If you lose the password or the link, nobody can recover the file, including us.",
    ],
  },
  {
    title: "What we never collect",
    items: [
      "Accounts, names, email addresses or phone numbers.",
      "Analytics, ads or tracking scripts. The site loads no third party code.",
      "Passwords, room keys, or the names and types of encrypted files.",
    ],
  },
  {
    title: "The limits",
    items: [
      "Public nearby drops and open rooms are not encrypted on your device, so our server could read them while they exist. Use a password or a private room for anything sensitive.",
      "File sizes are not hidden.",
      "Our hosting provider, Cloudflare, sees your IP address to deliver the site and to rate limit abuse. We don't store it. Abuse limits keep a request counter per network for up to an hour, and each drop carries a keyed code, changed daily, that can't be turned back into your address and is deleted with the drop.",
      "Your device keeps your delete tokens and theme choice in its own storage. They never leave it.",
    ],
  },
];

const Privacy = () => (
  <article className='mx-auto max-w-[680px] px-6 pb-24 pt-32'>
    <p className='caption-3 uppercase tracking-widest text-brand'>Privacy</p>
    <h1 className='heading-3 mt-3 text-ink'>Built to forget</h1>
    <p className='body-3 mt-4 text-ink-muted'>
      Droplr keeps only what it needs to deliver your drop, and only for as long as the drop lives. Here is
      exactly what that means.
    </p>

    {SECTIONS.map((section) => (
      <section key={section.title} className='mt-12'>
        <h2 className='heading-6 text-ink'>{section.title}</h2>
        <ul className='mt-4 space-y-3'>
          {section.items.map((item) => (
            <li key={item} className='body-6 flex gap-3 text-ink-muted'>
              <span aria-hidden='true' className='mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand' />
              {item}
            </li>
          ))}
        </ul>
      </section>
    ))}

    <div className='mt-16 rounded-2xl border border-edge bg-subtle p-6'>
      <p className='body-5 text-ink'>Ready to share something?</p>
      <Link to='/zone' className='btn btn-primary button-sm mt-4'>
        Start sharing nearby
      </Link>
    </div>
  </article>
);

export default Privacy;
