"use client";

import * as React from "react";
import Image from "next/image";
import { toast } from "sonner";
import { saveClient } from "@/app/admin/content-actions";
import { callApi } from "@/lib/api-client";
import { LIMITS, clientDraft, clientPublishErrors, fieldErrors, type ClientInput } from "@/lib/content-schema";
import type { ClientRow } from "@/lib/content";
import { Button } from "@/components/ui/button";
import { Field, FormShell, Panel, TextField, useContentForm } from "./content-form";

const empty: ClientInput = {
  name: "",
  industry: "",
  services: "",
  summary: "",
  website: "",
  logoAlt: "",
};

type LogoEdit = { file: Blob; preview: string } | "remove" | null;

export function ClientForm({ item }: { item?: ClientRow }) {
  const [logo, setLogo] = React.useState<LogoEdit>(null);
  const [logoError, setLogoError] = React.useState("");
  const [reading, setReading] = React.useState(false);
  const [fetchingLogo, setFetchingLogo] = React.useState(false);
  const lastFetchedUrl = React.useRef("");

  const preview = logo === "remove" ? null : (logo?.preview ?? (item?.logoId ? `/client-logo/${item.logoId}` : null));

  const { values, errors, message, pending, set, touch, submit, cancel } = useContentForm<ClientInput>({
    initial: item?.data ?? empty,
    backHref: "/admin/clients",
    onReset: () => {
      setLogo(null);
      setLogoError("");
    },
    validate: (input, published) => {
      const parsed = clientDraft.safeParse(input);
      if (!parsed.success) return fieldErrors(parsed.error);
      return published ? clientPublishErrors(parsed.data) : {};
    },
    save: (input, published) => {
      let upload: FormData | "remove" | null = null;
      if (logo === "remove") upload = logo;
      else if (logo) {
        upload = new FormData();
        upload.set("logo", logo.file, "logo.png");
      }
      return saveClient({ id: item?.id ?? null, version: item?.version ?? 0, published }, input, upload);
    },
  });

  async function choose(file: File | Blob) {
    setLogoError("");
    setReading(true);
    const result = await resizeLogo(file).catch(() => null);
    setReading(false);
    if (!result) return setLogoError("That file couldn't be read. Use a PNG, JPEG, or WebP logo.");
    setLogo({ file: result, preview: URL.createObjectURL(result) });
    touch();
  }

  const fetchLogo = React.useCallback(
    async (websiteUrl: string, silent = false) => {
      const trimmed = websiteUrl.trim();
      if (!/^https?:\/\/[^/\s]+\.[^/\s]+/i.test(trimmed)) {
        if (!silent) setLogoError("Enter a full website address starting with https:// first.");
        return;
      }
      lastFetchedUrl.current = trimmed;
      setLogoError("");
      setFetchingLogo(true);
      const res = await callApi<{ dataUrl: string }>("/api/admin/clients/fetch-logo", "POST", { url: trimmed });
      setFetchingLogo(false);
      if (!res.ok) {
        if (!silent) setLogoError(res.message);
        return;
      }
      try {
        const fetched = await fetch(res.data.dataUrl).then((r) => r.blob());
        const resized = await resizeLogo(fetched);
        if (!resized) {
          if (!silent) setLogoError("Fetched logo could not be processed. Upload one manually.");
          return;
        }
        setLogo({ file: resized, preview: URL.createObjectURL(resized) });
        touch();
        toast.success("Logo fetched from website");
      } catch {
        if (!silent) setLogoError("Could not process the fetched logo.");
      }
    },
    [touch],
  );

  // Auto-fetch the logo once when a valid website URL is entered and no logo is set yet.
  React.useEffect(() => {
    const trimmed = values.website.trim();
    if (preview || !trimmed || trimmed === lastFetchedUrl.current) return;
    if (!/^https?:\/\/[^/\s]+\.[a-z]{2,}/i.test(trimmed)) return;
    const timer = setTimeout(() => void fetchLogo(trimmed, true), 700);
    return () => clearTimeout(timer);
  }, [values.website, preview, fetchLogo]);

  return (
    <FormShell
      published={item?.published ?? false}
      pending={pending || reading || fetchingLogo}
      message={message}
      onSubmit={submit}
      onCancel={cancel}
    >
      <Panel title="Client details">
        <TextField label="Client name" value={values.name} onChange={(v) => set("name", v)} max={LIMITS.name} error={errors.name} />
        <TextField
          label="Industry (optional)"
          hint="For example: Healthcare, Fitness studio, Real estate, E-commerce."
          value={values.industry}
          onChange={(v) => set("industry", v)}
          max={LIMITS.title}
          error={errors.industry}
        />
        <TextField
          label="What we built (optional)"
          hint="For example: Website, online booking, and AI follow-ups."
          value={values.services}
          onChange={(v) => set("services", v)}
          max={120}
          error={errors.services}
        />
        <TextField
          label="Short summary (optional)"
          hint="One or two sentences about the client or project."
          multiline
          value={values.summary}
          onChange={(v) => set("summary", v)}
          max={LIMITS.summary}
          error={errors.summary}
        />
        <TextField
          label="Website (optional)"
          hint="The full address, starting with https://"
          value={values.website}
          onChange={(v) => set("website", v)}
          max={LIMITS.url}
          error={errors.website}
        />
      </Panel>

      <Panel title="Logo" hint="Optional. Auto-fetched when you enter a website URL, or upload a PNG/WebP/JPEG manually." error={errors.logo}>
        {preview ? (
          <div className="flex h-24 w-48 items-center justify-center rounded-md border bg-muted/30 p-3">
            <Image src={preview} alt="Logo preview" width={320} height={160} unoptimized className="max-h-full max-w-full object-contain" />
          </div>
        ) : null}
        {values.website.trim() ? (
          <Button
            type="button"
            variant="outline"
            disabled={fetchingLogo || reading || pending}
            className="h-11 self-start md:h-9"
            onClick={() => void fetchLogo(values.website, false)}
          >
            {fetchingLogo ? "Fetching logo…" : preview ? "Re-fetch logo from website" : "Fetch logo from website"}
          </Button>
        ) : null}
        <Field label={preview ? "Replace logo" : "Upload logo"} error={logoError}>
          {(props) => (
            <input
              {...props}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="min-h-11 max-w-full text-sm file:mr-3 file:h-9 file:rounded-md file:border file:border-input file:bg-transparent file:px-3"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void choose(file);
              }}
            />
          )}
        </Field>
        {preview ? (
          <>
            <TextField
              label="Logo description (optional)"
              hint="Defaults to the client's name if left blank."
              value={values.logoAlt}
              onChange={(v) => set("logoAlt", v)}
              max={LIMITS.alt}
              error={errors.logoAlt}
            />
            <Button
              variant="outline"
              className="h-11 self-start md:h-9"
              onClick={() => {
                setLogo("remove");
                touch();
              }}
            >
              Remove logo
            </Button>
          </>
        ) : null}
      </Panel>
    </FormShell>
  );
}

/** Resize logos in the browser while preserving transparency (PNG/WebP). */
async function resizeLogo(file: Blob): Promise<Blob | null> {
  const bitmap = await createImageBitmap(file);
  const maxEdge = 800;
  let scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));

  try {
    for (let attempt = 0; attempt < 5; attempt++, scale *= 0.8) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) return null;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (blob && blob.size <= LIMITS.imageBytes) return blob;
    }
    return null;
  } finally {
    bitmap.close();
  }
}
