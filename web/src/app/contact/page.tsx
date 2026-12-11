import type { Metadata } from "next";
import { Suspense } from "react";
import { COMPANY_LIST_ID } from "@/components/contact-form";
import { ContactSection, ContactSectionFromQuery } from "@/components/contact-section";
import { PageHeader } from "@/components/page-header";
import { getCompanies } from "@/lib/jobs";

export const metadata: Metadata = { title: "Contact" };

export default function ContactPage() {
  return (
    <>
      <PageHeader
        title="Contact"
        description="Ask to remove a company, suggest one, report a problem or send feedback."
      />
      <Suspense fallback={<ContactSection initialTopic="remove" />}>
        <ContactSectionFromQuery />
      </Suspense>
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
