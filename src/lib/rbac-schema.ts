import { z } from "zod";

export const PERMISSIONS = [
  { key: "enquiries", label: "Enquiries", group: "Contact" },
  { key: "applications", label: "Applications", group: "Contact" },
  { key: "campaigns", label: "Email campaigns", group: "Contact" },
  { key: "clients", label: "Clients", group: "Content" },
  { key: "case-studies", label: "Case studies", group: "Content" },
  { key: "services", label: "Services", group: "Content" },
  { key: "testimonials", label: "Testimonials", group: "Content" },
  { key: "careers", label: "Careers", group: "Content" },
  { key: "invoices", label: "Invoices", group: "Content" },
  { key: "hr", label: "HR & Team", group: "Access" },
  { key: "users", label: "Users & Roles", group: "Access" },
] as const;

export type Permission = (typeof PERMISSIONS)[number]["key"];
export const ALL_PERMISSIONS: Permission[] = PERMISSIONS.map((p) => p.key);
export const PERMISSION_KEYS = ALL_PERMISSIONS as [Permission, ...Permission[]];

const cleanLine = (max: number, message: string) =>
  z
    .string()
    .transform((s) => s.replace(/[\u0000-\u001f\u007f]+/g, " ").trim())
    .pipe(z.string().min(1, message).max(max, message));

const optionalLine = (max: number, message: string) =>
  z
    .string()
    .transform((s) => s.replace(/[\u0000-\u001f\u007f]+/g, " ").trim())
    .pipe(z.string().max(max, message));

export const roleSchema = z.object({
  name: cleanLine(60, "Enter a role name (up to 60 characters)."),
  description: optionalLine(240, "Keep the description under 240 characters.").optional().default(""),
  permissions: z
    .array(z.enum(PERMISSION_KEYS))
    .min(1, "Choose at least one permission.")
    .transform((list) => [...new Set(list)]),
});

export const createUserSchema = z.object({
  name: cleanLine(100, "Enter a name (up to 100 characters)."),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
  password: z.string().min(8, "Password must be at least 8 characters.").max(200),
  roleId: z.string().trim().min(1, "Choose a role."),
});

export const updateUserSchema = z.object({
  name: cleanLine(100, "Enter a name (up to 100 characters)."),
  roleId: z.string().trim().min(1, "Choose a role."),
  password: z
    .string()
    .max(200)
    .refine((v) => v === "" || v.length >= 8, "Password must be at least 8 characters.")
    .optional(),
});

export type RoleRecord = {
  id: string;
  name: string;
  description: string;
  permissions: Permission[];
  isSystem: boolean;
  userCount: number;
};

export type UserRecord = {
  id: string;
  name: string;
  email: string;
  roleId: string | null;
  roleName: string;
  createdAt: string;
};
