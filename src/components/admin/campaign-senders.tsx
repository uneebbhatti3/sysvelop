"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowDownIcon, ArrowUpIcon, CheckCircle2Icon, PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { callApi } from "@/lib/api-client";
import type { AdminMailSender } from "@/lib/campaign/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type FormState = {
  id: string | null;
  label: string;
  email: string;
  host: string;
  port: string;
  password: string;
  dailyLimit: string;
  enabled: boolean;
};

const emptyForm: FormState = {
  id: null,
  label: "",
  email: "",
  host: "smtp.hostinger.com",
  port: "465",
  password: "",
  dailyLimit: "0",
  enabled: true,
};

export function CampaignSenders({ initial }: { initial: AdminMailSender[] }) {
  const router = useRouter();
  const [senders, setSenders] = React.useState<AdminMailSender[]>(initial);
  const [nowMs, setNowMs] = React.useState<number>(() => Date.now());
  const [form, setForm] = React.useState<FormState>(emptyForm);
  const [showForm, setShowForm] = React.useState(initial.length === 0);
  const [pendingId, setPendingId] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  async function refresh() {
    const res = await fetch("/api/admin/campaigns/senders", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { senders: AdminMailSender[] };
      setSenders(data.senders);
      setNowMs(Date.now());
    }
    router.refresh();
  }

  function startEdit(s: AdminMailSender) {
    setForm({
      id: s.id,
      label: s.label,
      email: s.email,
      host: s.host,
      port: String(s.port),
      password: "",
      dailyLimit: String(s.dailyLimit),
      enabled: s.enabled,
    });
    setShowForm(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const payload = {
        label: form.label,
        email: form.email,
        host: form.host,
        port: Number(form.port) || 465,
        password: form.password,
        dailyLimit: Number(form.dailyLimit) || 0,
        enabled: form.enabled,
      };
      const result = form.id
        ? await callApi(`/api/admin/campaigns/senders/${form.id}`, "PATCH", { action: "save", ...payload })
        : await callApi("/api/admin/campaigns/senders", "POST", payload);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(form.id ? "Sender updated." : "Sender account added.");
      setForm(emptyForm);
      setShowForm(false);
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  async function runAction(id: string, body: Record<string, unknown>, successMsg: string) {
    setPendingId(id);
    try {
      const result = await callApi(`/api/admin/campaigns/senders/${id}`, "PATCH", body);
      if (!result.ok) {
        toast.error(result.message);
        await refresh();
        return;
      }
      toast.success(successMsg);
      await refresh();
    } finally {
      setPendingId(null);
    }
  }

  async function handleDelete(s: AdminMailSender) {
    if (!window.confirm(`Remove sender account ${s.email}?`)) return;
    setPendingId(s.id);
    try {
      const result = await callApi(`/api/admin/campaigns/senders/${s.id}`, "DELETE");
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success("Sender removed.");
      await refresh();
    } finally {
      setPendingId(null);
    }
  }

  function statusFor(s: AdminMailSender) {
    if (!s.enabled) return { label: "Disabled", variant: "outline" as const };
    if (s.cooldownUntil && new Date(s.cooldownUntil).getTime() > nowMs) {
      return { label: "Cooldown", variant: "destructive" as const };
    }
    if (s.dailyLimit > 0 && s.sentToday >= s.dailyLimit) {
      return { label: "Limit reached", variant: "secondary" as const };
    }
    return { label: "Active", variant: "default" as const };
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Campaigns send from <strong>#1</strong> first. When an account reaches its daily limit or hits an SMTP rate limit,
          sending automatically switches to the next active account. Passwords are encrypted at rest.
        </p>
        <Button
          onClick={() => {
            setForm(emptyForm);
            setShowForm((prev) => !prev);
          }}
        >
          <PlusIcon />
          Add sender
        </Button>
      </div>

      {showForm ? (
        <form onSubmit={handleSave} className="grid gap-4 rounded-lg border bg-card p-5">
          <h2 className="text-base font-medium">{form.id ? "Edit sender account" : "Add sender account"}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sender-email">Email address</Label>
              <Input
                id="sender-email"
                type="email"
                required
                placeholder="outreach1@sysvelop.com"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sender-password">
                SMTP password {form.id ? "(leave blank to keep current)" : ""}
              </Label>
              <Input
                id="sender-password"
                type="password"
                required={!form.id}
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sender-label">Label (optional)</Label>
              <Input
                id="sender-label"
                placeholder="Primary Hostinger"
                value={form.label}
                onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sender-limit">Daily limit (0 = no cap, failover on SMTP limit)</Label>
              <Input
                id="sender-limit"
                type="number"
                min={0}
                max={100000}
                value={form.dailyLimit}
                onChange={(e) => setForm((f) => ({ ...f, dailyLimit: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sender-host">SMTP host</Label>
              <Input
                id="sender-host"
                required
                value={form.host}
                onChange={(e) => setForm((f) => ({ ...f, host: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sender-port">SMTP port</Label>
              <Input
                id="sender-port"
                type="number"
                min={1}
                max={65535}
                required
                value={form.port}
                onChange={(e) => setForm((f) => ({ ...f, port: e.target.value }))}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4"
              checked={form.enabled}
              onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
            />
            Enabled for campaign sending
          </label>

          <div className="flex gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : form.id ? "Save changes" : "Save sender"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setForm(emptyForm);
                setShowForm(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      {senders.length === 0 ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No sender accounts added yet. Until you add one here, campaigns use your server&apos;s default SMTP environment variables.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {senders.map((s, idx) => {
            const st = statusFor(s);
            const busy = pendingId === s.id;
            const inCooldown = Boolean(s.cooldownUntil && new Date(s.cooldownUntil).getTime() > nowMs);
            return (
              <div key={s.id} className="flex flex-col gap-3 rounded-lg border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium tabular-nums">#{idx + 1}</span>
                    <span className="font-medium break-all">{s.email}</span>
                    {s.label ? <span className="text-sm text-muted-foreground">({s.label})</span> : null}
                    <Badge variant={st.variant}>{st.label}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {s.host}:{s.port} · Sent today:{" "}
                    <span className="tabular-nums font-medium text-foreground">
                      {s.sentToday}
                      {s.dailyLimit > 0 ? ` / ${s.dailyLimit}` : " (auto-failover on SMTP limit)"}
                    </span>
                  </p>
                  {s.lastError ? <p className="mt-1 text-xs break-words text-destructive">{s.lastError}</p> : null}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy || idx === 0}
                    aria-label="Move up"
                    onClick={() => runAction(s.id, { action: "move", direction: "up" }, "Priority updated.")}
                  >
                    <ArrowUpIcon className="size-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy || idx === senders.length - 1}
                    aria-label="Move down"
                    onClick={() => runAction(s.id, { action: "move", direction: "down" }, "Priority updated.")}
                  >
                    <ArrowDownIcon className="size-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => runAction(s.id, { action: "test" }, `${s.email} connected successfully.`)}
                  >
                    <CheckCircle2Icon className="size-3.5" />
                    Test
                  </Button>
                  {inCooldown ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => runAction(s.id, { action: "clear_cooldown" }, "Cooldown cleared.")}
                    >
                      Clear cooldown
                    </Button>
                  ) : null}
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => runAction(s.id, { action: "toggle", enabled: !s.enabled }, s.enabled ? "Sender disabled." : "Sender enabled.")}
                  >
                    {s.enabled ? "Disable" : "Enable"}
                  </Button>
                  <Button variant="outline" size="sm" disabled={busy} onClick={() => startEdit(s)}>
                    Edit
                  </Button>
                  <Button variant="outline" size="sm" disabled={busy} aria-label="Delete sender" onClick={() => handleDelete(s)}>
                    <Trash2Icon className="size-3.5 text-destructive" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
