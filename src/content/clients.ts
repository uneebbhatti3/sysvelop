export type Client = {
  id: string;
  name: string;
  industry?: string;
  services?: string;
  summary?: string;
  website?: string;
  logo?: { src: string; alt: string };
};

export const clientsSection = {
  eyebrow: "Clients",
  heading: "Businesses we build and run systems for.",
  viewAll: "View all clients",
} as const;

export const clientsPage = {
  metaTitle: "Clients",
  metaDescription: "Businesses and teams that work with Sysvelop on websites, apps, and AI automation.",
  breadcrumbHome: "Home",
  breadcrumbClients: "Clients",
  eyebrow: "Clients",
  heading: "Teams and businesses we work with.",
  intro: "From clinics and studios to growing service brands, here are the businesses running on systems built by Sysvelop.",
  emptyHeading: "Client list coming soon.",
  emptyText: "We are updating our client directory. In the meantime, tell us about your business and what you need built.",
  emptyCta: "Start a project",
  visitSite: "Visit website",
} as const;
