import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return (
    <article className="mx-auto flex max-w-2xl flex-col gap-8 text-sm [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-medium [&_p+p]:mt-3">
      <header>
        <h1 className="text-xl font-semibold">About yoink</h1>
        <p className="mt-2 text-subtle-foreground">
          A free list of IT and design jobs in Slovenia, read every day from the careers pages of Slovenian tech
          companies.
        </p>
      </header>

      <section>
        <h2>How it works</h2>
        <p>
          Once a day, yoink opens each company&apos;s own careers page and notes the jobs listed there. The first time it
          sees a job, it opens that job&apos;s ad once to sort it by category, seniority, work mode and location, and to
          write a one-line summary in English. Titles are shown exactly as the company published them.
        </p>
        <p>
          Only careers pages are read: no job boards, aggregators or recruitment platforms&apos; APIs. Every job links
          straight to the company&apos;s own ad. Jobs that disappear from a careers page are removed from the list after
          two daily checks. Jobs first seen more than six months ago are marked as an old posting.
        </p>
        <p>
          The list is copied automatically and can be out of date or wrongly sorted. The company&apos;s own ad is always
          the one that counts.
        </p>
      </section>

      <section>
        <h2>What is stored</h2>
        <p>
          The job title, location, work mode, our own summary and a link. No job descriptions are copied, and no
          personal data from ads (names, emails or phone numbers) is kept. The site has no accounts.
        </p>
      </section>

      <section>
        <h2>Removing a company</h2>
        <p>
          If you run a company listed here and would rather not be, email{" "}
          <span className="font-medium">{CONTACT_EMAIL}</span>. We stop reading your careers page and hide your jobs
          within 48 hours. You can see every tracked company on the{" "}
          <Link href="/companies" className="rounded-sm text-brand underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2">
            companies page
          </Link>
          .
        </p>
      </section>

      <section id="bot" className="scroll-mt-20">
        <h2>The bot</h2>
        <p>
          yoink reads pages with a crawler that identifies itself as{" "}
          <code className="rounded-sm bg-muted px-1 text-meta">JobBot/1.0 (+https://yoink-jobs.netlify.app/bot)</code>
          . It tries to be a polite visitor:
        </p>
        <ul className="mt-3 list-disc space-y-1 pl-6">
          <li>It respects robots.txt.</li>
          <li>It loads each careers page once a day.</li>
          <li>It opens each job ad once, ever.</li>
          <li>It sends one request at a time to a site, with a short pause between requests.</li>
        </ul>
        <p>
          To block it, disallow <code className="rounded-sm bg-muted px-1 text-meta">JobBot</code> in your
          robots.txt, or email <span className="font-medium">{CONTACT_EMAIL}</span>.
        </p>
      </section>
    </article>
  );
}
