import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "About" };

const linkClass =
  "rounded-sm text-brand underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2";
const codeClass = "rounded-sm bg-muted px-1 text-meta";

/**
 * A plain document: each section is a title over its text, under a thin divider. From 1024px the sections
 * run in two columns, each narrow enough to read comfortably.
 */
function Section({
  id,
  title,
  children,
}: {
  id?: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={id ? `${id}-title` : undefined}
      className="flex scroll-mt-6 flex-col gap-2 border-t py-6"
    >
      <h2
        id={id ? `${id}-title` : undefined}
        className="text-base leading-tight font-medium text-foreground"
      >
        {title}
      </h2>
      <div className="max-w-prose [&_p+p]:mt-2 [&_p+ul]:mt-2 [&_ul+p]:mt-2 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_ul]:marker:text-muted-foreground">
        {children}
      </div>
    </section>
  );
}

export default function AboutPage() {
  return (
    <>
      <PageHeader
        title="About yoink"
        description="What yoink is, how it works, what it stores, and the bot that reads the pages."
      />
      <article className="grid pb-12 text-sm leading-relaxed text-subtle-foreground lg:grid-cols-2 lg:gap-x-12">
        <div>
          <Section id="is" title="What yoink is">
            <ul>
              <li>
                The careers pages of IT companies hiring in Slovenia, local or
                not, checked every day so you don&apos;t have to.
              </li>
              <li>All their open jobs in one list.</li>
              <li>
                Used alongside MojeDelo, LinkedIn and Facebook groups. It
                replaces going through careers pages one by one.
              </li>
            </ul>
          </Section>

          <Section id="isnt" title="What yoink isn't">
            <ul>
              <li>
                A replacement for job boards, LinkedIn or Facebook groups.
              </li>
              <li>
                A job board scraper. It doesn&apos;t read MojeDelo, LinkedIn or
                Facebook groups.
              </li>
              <li>
                A replacement for the company&apos;s careers page. It shows only
                a category and a short summary, on purpose. For the full ad and
                to apply, go to the company&apos;s page.
              </li>
            </ul>
          </Section>

          <Section id="stored" title="What is stored">
            <p>
              The job title, location, work mode, our own summary and a link. No
              job descriptions are copied, and no personal data from ads (names,
              emails or phone numbers) is kept. The site has no accounts.
            </p>
          </Section>

          <Section id="remove" title="Removing a company">
            <p>
              If you run a company listed here and would rather not be,{" "}
              <Link href="/contact?topic=remove" className={linkClass}>
                send a removal request
              </Link>{" "}
              and we&apos;ll stop reading your careers page and hide your jobs.
              You can see every tracked company on the{" "}
              <Link href="/companies" className={linkClass}>
                companies page
              </Link>
              .
            </p>
          </Section>
        </div>

        <div>
          <Section id="how" title="How it works">
            <ul>
              <li>
                Once a day, yoink opens each company&apos;s careers page and
                notes the jobs listed there.
              </li>
              <li>
                The first time it sees a job, it opens the ad once to sort it by
                category, seniority, work mode and location, and writes a
                one-line summary in English.
              </li>
              <li>
                Only jobs based in Slovenia are listed. A job at a
                company&apos;s office abroad, or remote with no mention of
                Slovenia, is left out.
              </li>
              <li>
                Titles are shown exactly as published. Every job links to the
                company&apos;s own ad.
              </li>
              <li>
                A job that disappears from its careers page is removed after two
                daily checks.
              </li>
              <li>
                Jobs first seen more than six months ago are marked as an old
                posting.
              </li>
            </ul>
            <p>
              It&apos;s all automatic, so it can be out of date or wrongly
              sorted. The company&apos;s own ad always counts.
            </p>
          </Section>

          <Section id="bot" title="The bot">
            <p>
              yoink reads pages with a crawler that identifies itself as{" "}
              <code className={codeClass}>
                JobBot/1.0 (+https://yoink-jobs.netlify.app/bot)
              </code>
              . It tries to be a polite visitor:
            </p>
            <ul>
              <li>It respects robots.txt.</li>
              <li>It loads each careers page once a day.</li>
              <li>It opens each job ad once, ever.</li>
              <li>
                It sends one request at a time to a site, with a short pause
                between requests.
              </li>
            </ul>
            <p>
              To block it, disallow <code className={codeClass}>JobBot</code> in
              your robots.txt, or{" "}
              <Link href="/contact?topic=remove" className={linkClass}>
                send a removal request
              </Link>
              .
            </p>
          </Section>
        </div>
      </article>
    </>
  );
}
