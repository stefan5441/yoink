import type { Metadata } from "next";
import { Suspense } from "react";
import { InboxIcon, MailCheckIcon, ShieldCheckIcon } from "lucide-react";
import { COMPANY_LIST_ID, ContactForm, ContactFormFromQuery } from "@/components/contact-form";
import { PageHeader } from "@/components/page-header";
import { getCompanies } from "@/lib/jobs";

export const metadata: Metadata = { title: "Contact" };

const PANEL = "rounded-lg border bg-card p-6 shadow-[var(--card-shadow,none)]";

const NEXT_STEPS = [
  {
    icon: MailCheckIcon,
    text: "Removal requests are confirmed by email to your work address. Once confirmed, yoink stops reading the careers page and hides its jobs within 48 hours.",
  },
  { icon: InboxIcon, text: "You only get a reply if you leave an email address." },
  {
    icon: ShieldCheckIcon,
    text: "Messages are kept by Netlify Forms, which hosts this site, and are only used to answer you.",
  },
];

export default function ContactPage() {
  return (
    <>
      <PageHeader
        title="Contact"
        description="Ask to remove a company, suggest one, report a problem or send feedback."
      />
      <div className="grid items-start gap-6 pb-12 lg:grid-cols-3">
        <section aria-label="Contact form" className={`${PANEL} lg:col-span-2`}>
          <Suspense fallback={<ContactForm initialTopic="remove" />}>
            <ContactFormFromQuery />
          </Suspense>
        </section>
        <aside aria-labelledby="next-steps" className={PANEL}>
          <h2 id="next-steps" className="mb-4 text-base leading-tight font-medium text-foreground">
            What happens next
          </h2>
          <ul className="flex flex-col gap-3 text-sm text-subtle-foreground">
            {NEXT_STEPS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex gap-3">
                <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
      <Suspense>
        <CompanyOptions />
      </Suspense>
    </>
  );
}

/** Tracked company names, suggested while typing in the company field (the field also takes any other name). */
async function CompanyOptions() {
  const companies = await getCompanies();
  return (
    <datalist id={COMPANY_LIST_ID}>
      {companies.map((c) => (
        <option key={c.slug} value={c.name} />
      ))}
    </datalist>
  );
}
