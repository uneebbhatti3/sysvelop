# Content: Approved Copy

Use this copy verbatim. Store it in `src/content/`. Do not add claims, numbers, or sentences that are not here. If a section needs more copy, propose it and wait for approval.

Voice: calm, precise, plain-spoken. Short active sentences, verb early. Outcomes over technology names. Banned vocabulary is listed in `CLAUDE.md`.

Exception (owner decision, Nov 2026): case studies and services are written by the owner in `/admin`. What is published there is approved copy. The service copy in §4 and §9 is only the starting content.

Items marked **[CONFIRM]** depend on an owner decision (see `docs/PRD.md` §10).

---

## Brand

- **Name:** Sysvelop
- **Tagline / hero headline:** The digital systems behind growing businesses.
- **Descriptor:** Websites, apps, and AI automation for small businesses: fast to load, simple to book, and engineered to run without constant attention.
- **One-liner (profiles, directories):** Sysvelop designs and builds websites, apps, and AI automation that help growing businesses look established, run efficiently, and get found.
- **Short bio (social):** The digital systems behind growing businesses. Websites, apps, and AI automation.

---

## Navigation

Links: Services (→ /services, with a dropdown of all 11 services) · Industries · Engagements · Work · FAQ · Contact **[PROPOSED: Industries, Engagements, dropdown]**
Button: Start a project

---

## 1. Hero

- **Eyebrow (monospace, small caps style):** Websites · Apps · AI automation
- **Headline:** The digital systems behind growing businesses.
- **Subheading:** Websites, apps, and AI automation for small businesses: fast to load, simple to book, and engineered to run without constant attention.
- **Primary button:** Start a project
- **Secondary button:** See our work

**Hero service index [PROPOSED]** (replaces the booking card, Nov 2026 redesign):

- Index label: What we build
- 01 Build: Websites, web apps, mobile apps, UI/UX design
- 02 Automate: Booking, lead follow-up, AI assistants, integrations
- 03 Grow: SEO, social media, content for search
- Regions line: Working with small businesses across the United States, United Kingdom, UAE, and Canada.

---

## 2. Proof strip

Renders only for metrics that have a verified value in `src/content/proof.ts`.

- **Metric 1 label:** Mobile load time
- **Metric 2 label:** Bookings handled automatically

Values and sources are supplied by the owner. Do not invent them. **[CONFIRM]**

---

## 3. Why one system

- **Eyebrow:** Why Sysvelop
- **Heading:** One connected system, not a pile of separate tools.
- **Intro:** Most businesses end up with a website here, a tool there, and a marketing plan somewhere else. Sysvelop builds them as one system.

**Cards**

1. **Fast from the first line of code.** A slow page loses the customer before they read a word. Speed is built in, then measured.
2. **Bookings that handle themselves.** Customers choose a time, the calendar updates, and confirmations send themselves.
3. **Automation for the routine work.** Follow-ups, reminders, and enquiries run in the background while you run the business.
4. **Built to be found.** Structure, speed, and on-page SEO are part of the build, not an afterthought.

---

## 4. Services

- **Eyebrow:** Services
- **Heading:** Build it. Automate it. Grow it.

**Build**
Websites, web apps, and mobile apps, designed for clarity and engineered for speed.

- Business websites
- Web applications
- Mobile apps
- UI/UX design

**Automate**
AI workflows and integrations that take repetitive work off your plate.

- Booking and scheduling automation
- Lead capture and follow-up
- AI assistants and automated replies
- Integrations between the tools you already use

**Grow**
SEO and social media that bring the right customers to what you've built.

- Technical and on-page SEO
- Social media management
- Content that supports search

**Service descriptions [PROPOSED]** (one line under each service item):

- Business websites: Sites that load fast, explain what you do, and turn visits into enquiries.
- Web applications: Customer portals, dashboards, and internal tools built around how your business runs.
- Mobile apps: iOS and Android apps for booking, loyalty, and the services your customers use every week.
- UI/UX design: Clear interfaces and a consistent design system, so every screen looks and works the same way.
- Booking and scheduling automation: Online booking connected to your calendar, with confirmations and reminders sent for you.
- Lead capture and follow-up: Every enquiry captured, routed to the right place, and followed up on time.
- AI assistants and automated replies: Assistants that answer common questions and qualify enquiries using your own information.
- Integrations between the tools you already use: Your CRM, calendar, payments, and email working from the same data.
- Technical and on-page SEO: Structure, speed, and metadata set up so search engines understand what you offer.
- Social media management: Planned, consistent posting that keeps your business visible between visits.
- Content that supports search: Service pages and articles written around what your customers search for.

---

## 4a. Industries [PROPOSED]

- **Eyebrow:** Industries
- **Heading:** Built for businesses that serve customers every day.
- **Clinics:** Online booking, patient intake forms, and appointment reminders.
- **Studios:** Class schedules, memberships, and booking for fitness, beauty, and creative studios.
- **Service providers:** Quote requests, job scheduling, and follow-ups for trades and professional services.
- **Local brands:** Websites and online ordering that help local shops get found and chosen.

---

## 4b. Engagements [PROPOSED]

No prices.

- **Eyebrow:** Engagements
- **Heading:** Three ways to start.
- **Project build:** A defined scope, a fixed quote, and a confirmed timeline for a new website, app, or automation. Best for: New builds and rebuilds
- **Ongoing support:** Monthly updates, monitoring, SEO, and improvements after launch, on a retainer. Best for: Live sites and apps
- **Audit:** A review of your current website, tools, and workflows, with a written list of what to fix first. Best for: Knowing where to begin
- **Link:** Discuss your project

---

## 4c. Technologies (stack supplied by owner, Nov 2026)

Items marked * were suggested additions; owner to confirm.

- **Eyebrow:** Technologies
- **Heading:** The tools behind the systems. [PROPOSED]
- **Frontend:** Next.js, React, TypeScript, Tailwind CSS, shadcn/ui, Framer Motion, GSAP
- **Backend:** Node.js, Python, Express.js, NestJS, PHP, Django, Flask, FastAPI
- **Mobile:** React Native, Flutter, Expo
- **AI and automation:** OpenAI, Claude, n8n, Zapier
- **Tools:** Docker, GitHub, GitHub Actions*, Vercel*, AWS*, Figma*, Postman*, Google Search Console*, Google Analytics*

---

## 5. Work

Renders only when at least one case study is published in `/admin/case-studies` (read through `src/content/projects.ts`).

- **Eyebrow:** Work
- **Heading:** Systems in use, with the numbers behind them.
- **Each card:** project name, label ("Client project" or "Studio project"), one-sentence summary, two or three result figures, stack as small tags, optional link.
- **Rule:** lead with the result. Label each project honestly.

---

## 6. FAQ

- **Eyebrow:** FAQ
- **Heading:** Questions, answered.

**What does Sysvelop build?**
Websites, web and mobile apps, and AI automation for small businesses, plus SEO and social media to help what we build get found.

**Who do you work with?**
Small and growing businesses, including service providers, clinics, studios, and local brands, across the United States, United Kingdom, UAE, and Canada.

**How does pricing work?**
Every project is scoped and quoted individually after a short conversation, so the price reflects what you actually need.

**How long does a project take?**
It depends on scope. A timeline is confirmed in your proposal before any work begins.

**What do you need from me to get started?**
A short description of your business, what you want the system to do, and any existing website or tools you use. We take it from there.

---

## 7. Final call to action

- **Heading:** Ready to build the system behind your business?
- **Text:** Tell us what you need. We'll reply with a clear plan.
- **Button:** Start a project

### Contact form

- **Heading above form:** Start a project
- **Fields:** Name · Email · Company (optional) · What do you need? · Message
- **"What do you need?" options:** Website · App · AI automation · SEO or social media · Not sure yet
- **Submit button:** Send message
- **Sending state:** Sending…
- **Success:** Thanks. Your message is in, and we'll be in touch soon.
- **Error:** Something went wrong sending your message. Please try again, or email us at hello@sysvelop.com.
- **Validation messages:** short and specific, for example "Enter a valid email address."
- **Privacy line under form:** We use your details only to reply to your enquiry.

---

## 8. Footer

- **Descriptor:** The digital systems behind growing businesses.
- **Columns:** Services · Work · FAQ · Contact
- **Contact email:** hello@sysvelop.com
- **Phone:** +92 300 949 0102 (dials +923009490102). Shown in the footer, beside the contact form, in the JSON-LD `telephone`, and on invoices.
- **Copyright:** © {current year} Sysvelop. All rights reserved.
- **Oversized background wordmark:** Sysvelop

---

## 9. Service pages [PROPOSED]

One page per service at `/services/{slug}`, plus `/services` listing them all. The full copy for each page
(summary, intro, four "What's included" items, three "A good fit when" lines, related services) lives in
`src/content/services.ts`; review it there. Service names and group lines are already approved.

- **Page labels:** Home · Services (breadcrumb) · What's included · A good fit when · Related services · All services
- **/services intro:** uses the approved one-liner.
- **/services meta description:** Websites, web and mobile apps, UI/UX design, booking automation, AI assistants, integrations, SEO, and social media for small businesses.
- **Service page title / description:** "{Service name} | Sysvelop" / the service summary.
- **Slugs:** business-websites, web-applications, mobile-apps, ui-ux-design, booking-automation, lead-follow-up, ai-assistants, integrations, technical-seo, social-media, search-content

---

## 10. Client testimonial form [PROPOSED]

Shown at `/testimonial/{token}`. The copy lives in `src/content/testimonials.ts`; review it there.

- **Heading:** Share your experience.
- **Intro:** Tell us what it was like to work with Sysvelop and what changed for your business.
- **Consent (required):** Sysvelop may publish this testimonial with my name, role, and company.
- **Success:** Thank you. Your testimonial has been received.
- **Home page section (hidden until one is published):** eyebrow "Testimonials", heading "In our clients' words."
- **Error page:** Something went wrong. / Try again

---

## SEO and metadata

- **Title (home):** Sysvelop | The digital systems behind growing businesses
- **Meta description:** Sysvelop builds fast websites, apps, and AI automation for small businesses, with online booking and workflows that keep the business moving.
- **Open Graph title:** Sysvelop: The digital systems behind growing businesses
- **Open Graph description:** Websites, apps, and AI automation for small businesses: fast to load, simple to book, and engineered to run without constant attention.
- **Open Graph image:** generated with `next/og`: dark background, wordmark, tagline.
- **JSON-LD `Organization`:** name "Sysvelop"; url from `NEXT_PUBLIC_SITE_URL`; logo from `/public/brand`; description = one-liner above; `sameAs` only for profiles the owner supplies. Include no address, phone number, team, or founders unless the owner provides them.
- **JSON-LD `WebSite`:** name and url.
- **404 page:** "This page isn't here." with a link: "Back to home".
