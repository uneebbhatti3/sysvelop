"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { PencilIcon, PlusIcon, ShieldCheckIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { callApi } from "@/lib/api-client";
import { ALL_PERMISSIONS, PERMISSIONS, type Permission, type RoleRecord } from "@/lib/rbac-schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Field, Panel } from "./content-form";

const GROUPS = ["Contact", "Content", "Access"] as const;
const PERM_LABEL = Object.fromEntries(PERMISSIONS.map((p) => [p.key, p.label])) as Record<Permission, string>;

export function RolesManager({ roles }: { roles: RoleRecord[] }) {
  const router = useRouter();
  const [editing, setEditing] = React.useState<RoleRecord | "new" | null>(null);
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [permissions, setPermissions] = React.useState<Permission[]>([]);
  const [error, setError] = React.useState("");
  const [deleting, setDeleting] = React.useState<RoleRecord | null>(null);
  const [pending, startTransition] = React.useTransition();

  function openNew() {
    setEditing("new");
    setName("");
    setDescription("");
    setPermissions(["enquiries", "clients"]);
    setError("");
  }

  function openEdit(role: RoleRecord) {
    setEditing(role);
    setName(role.name);
    setDescription(role.description);
    setPermissions(role.permissions);
    setError("");
  }

  function toggle(key: Permission) {
    setPermissions((prev) => (prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]));
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setError("");
    startTransition(async () => {
      const isNew = editing === "new";
      const res = await callApi(isNew ? "/api/admin/roles" : `/api/admin/roles/${editing.id}`, isNew ? "POST" : "PATCH", {
        name,
        description,
        permissions,
      });
      if (!res.ok) return setError(res.message);
      toast.success(isNew ? "Role created" : "Role updated");
      setEditing(null);
      router.refresh();
    });
  }

  function remove(role: RoleRecord) {
    startTransition(async () => {
      const res = await callApi(`/api/admin/roles/${role.id}`, "DELETE");
      if (!res.ok) return void toast.error(res.message);
      toast.success("Role deleted");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-[62ch] text-sm leading-relaxed text-muted-foreground">
          Create custom roles and choose which admin modules each role can access. Assign roles to team members on the Users page.
        </p>
        <Button type="button" className="h-11 self-start px-4 md:h-9" onClick={openNew}>
          <PlusIcon />
          Add role
        </Button>
      </div>

      {editing !== null ? (
        <form onSubmit={save}>
          <Panel title={editing === "new" ? "New role" : `Edit role: ${editing.name}`} error={error}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Role name">
                {(props) => (
                  <Input
                    {...props}
                    required
                    maxLength={60}
                    placeholder="e.g. Marketing, Content Editor, HR"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-11 bg-card md:h-9"
                  />
                )}
              </Field>
              <Field label="Description (optional)">
                {(props) => (
                  <Input
                    {...props}
                    maxLength={240}
                    placeholder="What this role can do"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="h-11 bg-card md:h-9"
                  />
                )}
              </Field>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium">Permissions</span>
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setPermissions([...ALL_PERMISSIONS])}>
                    Select all
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setPermissions([])}>
                    Clear
                  </Button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                {GROUPS.map((group) => (
                  <div key={group} className="rounded-md border bg-muted/20 p-3">
                    <p className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">{group}</p>
                    <div className="flex flex-col gap-1">
                      {PERMISSIONS.filter((p) => p.group === group).map((p) => (
                        <label key={p.key} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            className="size-4"
                            checked={permissions.includes(p.key)}
                            onChange={() => toggle(p.key)}
                          />
                          {p.label}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={pending} className="h-11 px-4 md:h-9">
                {editing === "new" ? "Create role" : "Save changes"}
              </Button>
              <Button type="button" variant="outline" disabled={pending} className="h-11 px-4 md:h-9" onClick={() => setEditing(null)}>
                Cancel
              </Button>
            </div>
          </Panel>
        </form>
      ) : null}

      <ul className="divide-y rounded-lg border bg-card">
        {roles.map((role) => (
          <li key={role.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <ShieldCheckIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                <span className="font-medium break-words">{role.name}</span>
                {role.isSystem ? <Badge variant="secondary">System</Badge> : null}
                <Badge variant="outline">
                  {role.userCount} {role.userCount === 1 ? "user" : "users"}
                </Badge>
              </div>
              {role.description ? <p className="mt-1 text-sm text-muted-foreground">{role.description}</p> : null}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {role.permissions.map((p) => (
                  <span key={p} className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                    {PERM_LABEL[p] ?? p}
                  </span>
                ))}
              </div>
            </div>

            {!role.isSystem ? (
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 text-muted-foreground md:size-9"
                  aria-label={`Edit ${role.name}`}
                  onClick={() => openEdit(role)}
                >
                  <PencilIcon />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 text-muted-foreground hover:text-destructive md:size-9"
                  aria-label={`Delete ${role.name}`}
                  onClick={() => setDeleting(role)}
                >
                  <Trash2Icon />
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this role?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting ? `“${deleting.name}” will be permanently deleted.` : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleting) remove(deleting);
                setDeleting(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
