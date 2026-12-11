"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  EyeOffIcon,
  LinkIcon,
  ListPlusIcon,
  MailCheckIcon,
  MailOpenIcon,
  SearchCheckIcon,
  ShieldCheckIcon,
  WrenchIcon,
  type LucideIcon,
} from "lucide-react";
import { ContactForm } from "@/components/contact-form";
import { isTopic, type Topic } from "@/lib/contact";

const PANEL = "rounded-lg border bg-card p-6 shadow-[var(--card-shadow,none)]";

type Step = { icon: LucideIcon; text: string };

const READ: Step = { icon: MailOpenIcon, text: "I read every message." };

/** What happens after sending, per topic; the Netlify line is added to every topic. */
const NEXT_STEPS: Record<Topic, readonly Step[]> = {
  remove: [
    { icon: MailCheckIcon, text: "I'll email your work address to confirm the request comes from the company." },
    {
      icon: EyeOffIcon,
      text: "Once you confirm, yoink stops reading the careers page and hides its jobs within 48 hours.",
    },
  ],
  suggest: [
    {
      icon: SearchCheckIcon,
      text: "I'll check that the company hires IT people in Slovenia and that yoink can read its careers page.",
    },
    { icon: ListPlusIcon, text: "If it fits, it's added, and its jobs show up after the next daily run." },
  ],
  problem: [
    { icon: WrenchIcon, text: "I'll look into it and fix what's wrong." },
    { icon: LinkIcon, text: "A link to the job or page makes it much faster to find." },
  ],
  feedback: [READ],
  other: [READ],
};

const STORAGE: Step = {
  icon: ShieldCheckIcon,
  text: "Messages are kept by Netlify Forms, which hosts this site, and are only used to answer you.",
};

/** The section with its topic preselected from `?topic=` (the about page links to `?topic=remove`). */
export function ContactSectionFromQuery() {
  const topic = useSearchParams().get("topic");
  return <ContactSection key={topic} initialTopic={isTopic(topic) ? topic : "remove"} />;
}

/** The form next to a "What happens next" panel that follows the chosen topic. */
export function ContactSection({ initialTopic }: { initialTopic: Topic }) {
  const [topic, setTopic] = useState<Topic>(initialTopic);

  return (
    <div className="grid items-start gap-6 pb-12 lg:grid-cols-3">
      <section aria-label="Contact form" className={`${PANEL} lg:col-span-2`}>
        <ContactForm topic={topic} onTopicChange={setTopic} />
      </section>
      <aside aria-labelledby="next-steps" className={PANEL}>
        <h2 id="next-steps" className="mb-4 text-base leading-tight font-medium text-foreground">
          What happens next
        </h2>
        <ul className="flex flex-col gap-3 text-sm text-subtle-foreground">
          {[...NEXT_STEPS[topic], STORAGE].map(({ icon: Icon, text }) => (
            <li key={text} className="flex gap-3">
              <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
