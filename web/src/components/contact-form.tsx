"use client";

import { useSearchParams } from "next/navigation";
import { useId, useRef, useState } from "react";
import { TriangleAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import {
  PROBLEM_TYPES,
  TOPIC_FIELDS,
  TOPICS,
  contactBody,
  isFreeMailDomain,
  isTopic,
  normalizeUrl,
  type Field,
  type FieldName,
  type Topic,
} from "@/lib/contact";
import { cn } from "@/lib/utils";

/** The id of the <datalist> of tracked company names, rendered by the page. */
export const COMPANY_LIST_ID = "tracked-companies";

/** Netlify Forms takes the POST at the static copy of the form (public/__forms.html), never at a Next route. */
const FORM_ENDPOINT = "/__forms.html";

/** Fields shown side by side from 768px; every other field spans the full width. */
const HALF_WIDTH: ReadonlySet<FieldName> = new Set(["name", "role"]);

type Values = Partial<Record<FieldName, string>>;
type Status = { kind: "idle" | "sending" | "error" } | { kind: "sent"; topic: Topic; values: Values };

/** The form with its topic preselected from `?topic=` (the about page links to `?topic=remove`). */
export function ContactFormFromQuery() {
  const topic = useSearchParams().get("topic");
  return <ContactForm key={topic} initialTopic={isTopic(topic) ? topic : "remove"} />;
}

export function ContactForm({ initialTopic }: { initialTopic: Topic }) {
  const [topic, setTopic] = useState<Topic>(initialTopic);
  // Shared across topics, so a value typed under one topic carries over to the next.
  const [values, setValues] = useState<Values>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const botField = useRef<HTMLInputElement>(null);
  const id = useId();

  const set = (name: FieldName, value: string) => setValues((v) => ({ ...v, [name]: value }));

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); // the browser has already checked required fields and formats
    setStatus({ kind: "sending" });
    try {
      const res = await fetch(FORM_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: contactBody(topic, values, botField.current?.value ?? ""),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setStatus({ kind: "sent", topic, values });
      setValues({});
    } catch {
      setStatus({ kind: "error" });
    }
  }

  if (status.kind === "sent") return <Sent topic={status.topic} values={status.values} onAgain={() => setStatus({ kind: "idle" })} />;

  const sending = status.kind === "sending";
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6" aria-busy={sending}>
      <div className="flex flex-col gap-2">
        <FieldLabel htmlFor={`${id}-topic`}>What&apos;s this about?</FieldLabel>
        <NativeSelect
          id={`${id}-topic`}
          name="topic"
          value={topic}
          onChange={(e) => {
            if (isTopic(e.target.value)) setTopic(e.target.value);
          }}
        >
          {TOPICS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </NativeSelect>
      </div>

      <div className="grid gap-x-4 gap-y-6 md:grid-cols-2">
        {TOPIC_FIELDS[topic].map((field) => (
          <div key={field.name} className={cn("flex min-w-0 flex-col gap-2", !HALF_WIDTH.has(field.name) && "md:col-span-2")}>
            <FormField
              id={`${id}-${field.name}`}
              field={field}
              value={values[field.name] ?? ""}
              onChange={(v) => set(field.name, v)}
            />
          </div>
        ))}
      </div>

      {/* Honeypot: hidden from people, filled in by bots; Netlify drops submissions that have it. */}
      <div hidden aria-hidden>
        <label>
          Leave this empty: <input ref={botField} name="bot-field" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Button type="submit" disabled={sending} className="h-11 px-4 md:h-9">
          {sending ? "Sending…" : "Send"}
        </Button>
        {status.kind === "error" && (
          <p role="alert" className="text-sm text-destructive">
            Couldn&apos;t send it. Try again in a minute.
          </p>
        )}
      </div>
    </form>
  );
}

function FieldLabel({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="text-sm leading-tight font-medium text-foreground">
      {children}
    </label>
  );
}

function FormField({
  id,
  field,
  value,
  onChange,
}: {
  id: string;
  field: Field;
  value: string;
  onChange: (value: string) => void;
}) {
  const hintId = `${id}-hint`;
  const warnId = `${id}-warn`;
  const isWorkEmail = field.name === "work_email";
  const freeMail = isWorkEmail && isFreeMailDomain(value);
  const describedBy = [isWorkEmail && hintId, freeMail && warnId].filter(Boolean).join(" ") || undefined;

  const common = {
    id,
    name: field.name,
    required: field.required,
    value,
    placeholder: field.placeholder,
    autoComplete: field.autoComplete,
    "aria-describedby": describedBy,
  };

  let control: React.ReactNode;
  if (field.kind === "textarea") {
    control = <Textarea {...common} maxLength={4000} onChange={(e) => onChange(e.target.value)} />;
  } else if (field.kind === "problem_type") {
    control = (
      <NativeSelect {...common} onChange={(e) => onChange(e.target.value)}>
        <option value="" disabled>
          Choose one
        </option>
        {PROBLEM_TYPES.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </NativeSelect>
    );
  } else {
    control = (
      <Input
        {...common}
        type={field.kind}
        inputMode={field.kind === "url" ? "url" : undefined}
        maxLength={field.kind === "url" ? 500 : 200}
        list={field.companyList ? COMPANY_LIST_ID : undefined}
        onChange={(e) => onChange(e.target.value)}
        onBlur={field.kind === "url" ? (e) => onChange(normalizeUrl(e.target.value)) : undefined}
      />
    );
  }

  return (
    <>
      <FieldLabel htmlFor={id}>
        {field.label}
        {!field.required && <span className="font-normal text-muted-foreground"> (optional)</span>}
      </FieldLabel>
      {control}
      {isWorkEmail && (
        <p id={hintId} className="text-meta text-muted-foreground">
          On the company&apos;s domain. I&apos;ll email it to confirm the request comes from the company.
        </p>
      )}
      {freeMail && (
        <p id={warnId} className="flex items-start gap-2 text-meta text-stale-foreground">
          <TriangleAlertIcon aria-hidden className="mt-px size-4 shrink-0" />
          This looks like a personal address. Use one on the company&apos;s domain so I can confirm.
        </p>
      )}
    </>
  );
}

function Sent({ topic, values, onAgain }: { topic: Topic; values: Values; onAgain: () => void }) {
  const next: Record<Topic, string> = {
    remove: `I'll email ${values.work_email} to confirm, then stop reading the careers page and hide its jobs within 48 hours.`,
    suggest: "I'll look at the careers page and add the company if it fits.",
    problem: "I'll look into it and fix it.",
    feedback: "Thanks for the note.",
    other: "Thanks for the note.",
  };
  const reply = topic !== "remove" && values.email ? ` If I have questions, I'll reply to ${values.email}.` : "";

  return (
    <div role="status" className="flex flex-col items-start gap-4">
      <div>
        <h2 className="text-base leading-tight font-medium text-foreground">Thanks, it&apos;s sent.</h2>
        <p className="mt-2 text-sm text-subtle-foreground">
          {next[topic]}
          {reply}
        </p>
      </div>
      <Button variant="outline" onClick={onAgain} className="h-11 px-4 md:h-9">
        Send another
      </Button>
    </div>
  );
}
