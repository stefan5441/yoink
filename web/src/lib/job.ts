// A job as the site lists it: plain data, safe to pass from server to client components.
export type ListedJob = {
  id: number;
  title: string;
  url: string;
  companyName: string;
  companySlug: string;
  group: string | null;
  category: string | null;
  seniority: string | null;
  workMode: string | null;
  cities: string[];
  summary: string | null;
  stale: boolean;
  firstSeenAt: Date;
};
