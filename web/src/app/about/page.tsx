import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "About" };

const linkClass =
  "rounded-sm text-brand underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2";
const codeClass = "rounded-sm bg-muted px-1 text-meta";

export default function AboutPage() {
  return (
    <>
      <PageHeader
        title="About yoink"
        description="What yoink is, how it works, what it stores, and the bot that reads the pages."
      />
      <article className="flex flex-col gap-12 [&_ul]:space-y-2 [&_p+p]:mt-3 [&_p+ul]:mt-3 [&_ul+p]:mt-3 [&_h2]:mb-3 pb-12 [&_ul]:pl-5 [&_h2]:font-medium text-subtle-foreground [&_h2]:text-foreground [&_ul]:marker:text-muted-foreground text-sm [&_h2]:text-base leading-relaxed [&_h2]:leading-tight [&_ul]:list-disc">
        <div className="gap-12 md:gap-8 grid md:grid-cols-2">
          <section>
            <h2>What yoink is</h2>
            <ul>
              <li>
                The careers pages of IT companies hiring in Slovenia, local or not, checked every day so you don&apos;t
                have to.
              </li>
              <li>All their open jobs in one list.</li>
              <li>
                Used alongside MojeDelo, LinkedIn and Facebook groups. It replaces going through careers pages one by
                one.
              </li>
            </ul>
          </section>

          <section>
            <h2>What yoink isn&apos;t</h2>
            <ul>
              <li>A replacement for job boards, LinkedIn or Facebook groups.</li>
              <li>A job board scraper. It doesn&apos;t read MojeDelo, LinkedIn or Facebook groups.</li>
              <li>
                A replacement for the company&apos;s careers page. It shows only a category and a short summary, on
                purpose. For the full ad and to apply, go to the company&apos;s page.
              </li>
            </ul>
          </section>
        </div>

        <section>
          <h2>How it works</h2>
          <ul>
            <li>Once a day, yoink opens each company&apos;s careers page and notes the jobs listed there.</li>
            <li>
              The first time it sees a job, it opens the ad once to sort it by category, seniority, work mode and
              location, and writes a one-line summary in English.
            </li>
            <li>
              Only jobs based in Slovenia are listed. A job at a company&apos;s office abroad, or remote with no mention
              of Slovenia, is left out.
            </li>
            <li>Titles are shown exactly as published. Every job links to the company&apos;s own ad.</li>
            <li>A job that disappears from its careers page is removed after two daily checks.</li>
            <li>Jobs first seen more than six months ago are marked as an old posting.</li>
            <li>
              It&apos;s all automatic, so it can be out of date or wrongly sorted. The company&apos;s own ad always
              counts.
            </li>
          </ul>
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
            If you run a company listed here and would rather not be,{" "}
            <Link href="/contact?topic=remove" className={linkClass}>
              send a removal request
            </Link>{" "}
            and we&apos;ll stop reading your careers page and hide your jobs. You can see every tracked company on the{" "}
            <Link href="/companies" className={linkClass}>
              companies page
            </Link>
            .
          </p>
        </section>

        <section id="bot" className="scroll-mt-6">
          <h2>The bot</h2>
          <p>
            yoink reads pages with a crawler that identifies itself as{" "}
            <code className={codeClass}>JobBot/1.0 (+https://yoink-jobs.netlify.app/bot)</code>. It tries to be a polite
            visitor:
          </p>
          <ul>
            <li>It respects robots.txt.</li>
            <li>It loads each careers page once a day.</li>
            <li>It opens each job ad once, ever.</li>
            <li>It sends one request at a time to a site, with a short pause between requests.</li>
          </ul>
          <p>
            To block it, disallow <code className={codeClass}>JobBot</code> in your robots.txt, or{" "}
            <Link href="/contact?topic=remove" className={linkClass}>
              send a removal request
            </Link>
            .
          </p>
        </section>
      </article>
    </>
  );
}
