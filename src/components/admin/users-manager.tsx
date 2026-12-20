"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { callApi } from "@/lib/api-client";
import type { RoleRecord, UserRecord } from "@/lib/rbac-schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
import { Field, Panel, controlClass } from "./content-form";

export function UsersManager({
  users,
  roles,
  currentUserId,
}: {
  users: UserRecord[];
  roles: RoleRecord[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = React.useState<UserRecord | "new" | null>(null);
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [roleId, setRoleId] = React.useState(roles[0]?.id ?? "");
  const [error, setError] = React.useState("");
  const [deleting, setDeleting] = React.useState<UserRecord | null>(null);
  const [pending, startTransition] = React.useTransition();

  function openNew() {
    setEditing("new");
    setName("");
    setEmail("");
    setPassword("");
    setRoleId(roles.find((r) => !r.isSystem)?.id ?? roles[0]?.id ?? "");
    setError("");
  }

  function openEdit(user: UserRecord) {
    setEditing(user);
    setName(user.name);
    setEmail(user.email);
    setPassword("");
    setRoleId(user.roleId ?? roles[0]?.id ?? "");
    setError("");
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setError("");
    startTransition(async () => {
      const isNew = editing === "new";
      const payload = isNew ? { name, email, password, roleId } : { name, roleId, ...(password ? { password } : {}) };
      const res = await callApi(isNew ? "/api/admin/users" : `/api/admin/users/${editing.id}`, isNew ? "POST" : "PATCH", payload);
      if (!res.ok) return setError(res.message);
      toast.success(isNew ? "User added" : "User updated");
      setEditing(null);
      router.refresh();
    });
  }

  function remove(user: UserRecord) {
    startTransition(async () => {
      const res = await callApi(`/api/admin/users/${user.id}`, "DELETE");
      if (!res.ok) return void toast.error(res.message);
      toast.success("User deleted");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-[62ch] text-sm leading-relaxed text-muted-foreground">
          Add team members to the admin panel and assign them a role. Each user signs in at /admin/login with their email and password.
        </p>
        <Button type="button" className="h-11 self-start px-4 md:h-9" onClick={openNew}>
          <PlusIcon />
          Add user
        </Button>
      </div>

      {editing !== null ? (
        <form onSubmit={save}>
          <Panel title={editing === "new" ? "Add user" : `Edit user: ${editing.email}`} error={error}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name">
                {(props) => (
                  <Input
                    {...props}
                    required
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-11 bg-card md:h-9"
                  />
                )}
              </Field>

              {editing === "new" ? (
                <Field label="Email address">
                  {(props) => (
                    <Input
                      {...props}
                      type="email"
                      required
                      maxLength={254}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-11 bg-card md:h-9"
                    />
                  )}
                </Field>
              ) : (
                <Field label="Email address">
                  {(props) => <Input {...props} disabled value={email} className="h-11 bg-muted/40 md:h-9" />}
                </Field>
              )}

              <Field label="Role">
                {(props) => (
                  <select
                    {...props}
                    required
                    value={roleId}
                    onChange={(e) => setRoleId(e.target.value)}
                    className={`${controlClass} h-11 md:h-9`}
                  >
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                )}
              </Field>

              <Field
                label={editing === "new" ? "Password" : "New password (optional)"}
                hint={editing === "new" ? "At least 8 characters." : "Leave blank to keep the current password."}
              >
                {(props) => (
                  <Input
                    {...props}
                    type="password"
                    required={editing === "new"}
                    minLength={editing === "new" ? 8 : undefined}
                    maxLength={200}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-11 bg-card md:h-9"
                  />
                )}
              </Field>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={pending} className="h-11 px-4 md:h-9">
                {editing === "new" ? "Create user" : "Save changes"}
              </Button>
              <Button type="button" variant="outline" disabled={pending} className="h-11 px-4 md:h-9" onClick={() => setEditing(null)}>
                Cancel
              </Button>
            </div>
          </Panel>
        </form>
      ) : null}

      <div className="overflow-hidden rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Role</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => {
              const isSelf = user.id === currentUserId;
              return (
                <TableRow key={user.id}>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{user.name}</span>
                      {isSelf ? <Badge variant="secondary">You</Badge> : null}
                    </div>
                    <p className="text-xs text-muted-foreground">{user.email}</p>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{user.roleName}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-11 text-muted-foreground md:size-9"
                        aria-label={`Edit ${user.name}`}
                        onClick={() => openEdit(user)}
                      >
                        <PencilIcon />
                      </Button>
                      {!isSelf ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-11 text-muted-foreground hover:text-destructive md:size-9"
                          aria-label={`Delete ${user.name}`}
                          onClick={() => setDeleting(user)}
                        >
                          <Trash2Icon />
                        </Button>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this user?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting ? `“${deleting.name}” (${deleting.email}) will immediately lose access to the admin panel.` : null}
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
