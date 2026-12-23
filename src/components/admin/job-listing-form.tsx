"use client";

import * as React from "react";
import { careers } from "@/content/careers";
import { callApi } from "@/lib/api-client";
import { EMPLOYMENT_TYPES, JOB_KINDS, listingSchema, slugify, zodFieldErrors, type ListingInput } from "@/lib/careers-schema";
import { Field, FormShell, Panel, Repeater, TextField, controlClass, useContentForm } from "./content-form";

type Values = Omit<ListingInput, "published">;

/** What the editor needs from a stored listing (dates already as YYYY-MM-DD). */
export type ListingItem = Values & { id: string; version: number; published: boolean };

const empty: Values = {
  title: "",
  slug: "",
  kind: "JOB",
  employmentType: "FULL_TIME",
  location: "Remote",
  summary: "",
  about: "",
  responsibilities: [""],
  requirements: [""],
  niceToHave: [],
  compensation: "",
  closesAt: "",
};

const API = "/api/admin/careers";

export function JobListingForm({ item }: { item?: ListingItem }) {
  const [slugEdited, setSlugEdited] = React.useState(false);
  const initial: Values = item ? { ...empty, ...item } : empty;

  const { values, errors, message, pending, set, submit, cancel } = useContentForm<Values>({
    initial,
    backHref: "/admin/careers",
    onReset: () => setSlugEdited(false),
    validate: (input, published) => {
      const parsed = listingSchema.safeParse({ ...input, published });
      return parsed.success ? {} : zodFieldErrors(parsed.error);
    },
    save: async (input, published) => {
      const listing = { ...input, published };
      const result = item
        ? await callApi(`${API}/${item.id}`, "PATCH", { action: "save", version: item.version, listing })
        : await callApi(API, "POST", listing);
      return result.ok ? { ok: true } : { ok: false, message: result.message, errors: result.errors };
    },
  });

  const list = (key: "responsibilities" | "requirements" | "niceToHave", title: string, hint: string, noun: string) => (
    <Panel title={title} hint={hint} error={errors[key]}>
      <Repeater items={values[key]} onChange={(v) => set(key, v)} blank="" max={20} noun={noun}>
        {(text, update, i) => <TextField label={`${noun[0].toUpperCase()}${noun.slice(1)} ${i + 1}`} value={text} onChange={update} max={300} />}
      </Repeater>
    </Panel>
  );

  return (
    <FormShell published={item?.published ?? false} pending={pending} message={message} onSubmit={submit} onCancel={cancel}>
      <Panel title="Role">
        <TextField
          label="Title"
          value={values.title}
          onChange={(title) => {
            set("title", title);
            if (!item && !slugEdited) set("slug", slugify(title));
          }}
          max={120}
          error={errors.title}
        />
        <TextField
          label="Page address"
          hint={
            item
              ? `https://careers.sysvelop.com/roles/${values.slug}. Fixed after creation, so shared links keep working.`
              : `https://careers.sysvelop.com/roles/${values.slug || "…"}. This can't be changed after you save.`
          }
          value={values.slug}
          readOnly={Boolean(item)}
          onChange={(slug) => {
            setSlugEdited(true);
            set("slug", slug);
          }}
          max={80}
          error={errors.slug}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type" error={errors.kind}>
            {(props) => (
              <select {...props} value={values.kind} onChange={(e) => set("kind", e.target.value as Values["kind"])} className={`${controlClass} h-11 md:h-9`}>
                {JOB_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {careers.kinds[k]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Hours" error={errors.employmentType}>
            {(props) => (
              <select
                {...props}
                value={values.employmentType}
                onChange={(e) => set("employmentType", e.target.value as Values["employmentType"])}
                className={`${controlClass} h-11 md:h-9`}
              >
                {EMPLOYMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {careers.employmentTypes[t]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        <TextField label="Location" value={values.location} onChange={(v) => set("location", v)} max={100} error={errors.location} />
        <TextField
          label="Summary"
          hint="One or two sentences. Shown in the list of roles and as the search description."
          multiline
          value={values.summary}
          onChange={(v) => set("summary", v)}
          max={300}
          error={errors.summary}
        />
        <TextField
          label="About the role"
          hint="Leave a blank line between paragraphs."
          multiline
          value={values.about}
          onChange={(v) => set("about", v)}
          max={5000}
          error={errors.about}
        />
      </Panel>

      {list("responsibilities", "Responsibilities", "Shown as a bulleted list.", "responsibility")}
      {list("requirements", "Requirements", "Shown as a bulleted list.", "requirement")}
      {list("niceToHave", "Nice to have", "Optional. Hidden on the page when empty.", "item")}

      <Panel title="Details">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Compensation"
            hint="Optional. Hidden on the page when empty."
            value={values.compensation}
            onChange={(v) => set("compensation", v)}
            max={120}
            error={errors.compensation}
          />
          <Field label="Last day to apply" hint="Optional. The role leaves the site after this day (UTC)." error={errors.closesAt}>
            {(props) => (
              <input {...props} type="date" value={values.closesAt} onChange={(e) => set("closesAt", e.target.value)} className={`${controlClass} h-11 md:h-9`} />
            )}
          </Field>
        </div>
      </Panel>
    </FormShell>
  );
}
