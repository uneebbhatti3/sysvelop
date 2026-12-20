"use client";

// Adapted from the shadcn dashboard-01 block (ui.shadcn.com/blocks), trimmed to what the
// dashboard needs.

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BriefcaseBusinessIcon,
  Building2Icon,
  ExternalLinkIcon,
  FileSignatureIcon,
  FileUserIcon,
  IdCardIcon,
  InboxIcon,
  ReceiptTextIcon,
  LayersIcon,
  LogOutIcon,
  MailIcon,
  QuoteIcon,
  ShieldCheckIcon,
  UserCogIcon,
  UsersIcon,
} from "lucide-react";
import { logout } from "@/app/admin/actions";
import { site } from "@/content/site";
import type { Permission } from "@/lib/rbac-schema";
import { LogoImage } from "@/components/shared/logo";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const contentLinks: { href: string; label: string; icon: typeof LayersIcon; permission: Permission }[] = [
  { href: "/admin/clients", label: "Clients", icon: Building2Icon, permission: "clients" },
  { href: "/admin/case-studies", label: "Case studies", icon: BriefcaseBusinessIcon, permission: "case-studies" },
  { href: "/admin/services", label: "Services", icon: LayersIcon, permission: "services" },
  { href: "/admin/testimonials", label: "Testimonials", icon: QuoteIcon, permission: "testimonials" },
  { href: "/admin/careers", label: "Careers", icon: UsersIcon, permission: "careers" },
  { href: "/admin/invoices", label: "Invoices", icon: ReceiptTextIcon, permission: "invoices" },
];

const accessLinks = [
  { href: "/admin/users", label: "Users", icon: UserCogIcon },
  { href: "/admin/roles", label: "Roles", icon: ShieldCheckIcon },
];

const APPLICATIONS = "/admin/careers/applications";

export function AppSidebar({
  open,
  newApplications,
  signedOffers,
  permissions,
  ...props
}: React.ComponentProps<typeof Sidebar> & { open: number; newApplications: number; signedOffers: number; permissions: Permission[] }) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  // The layout persists across pages, so the mobile drawer has to be closed by hand.
  const close = () => setOpenMobile(false);
  const can = (p: Permission) => permissions.includes(p);
  const visibleContent = contentLinks.filter((l) => can(l.permission));
  const showContact = can("enquiries") || can("applications") || can("campaigns");
  const showHr = can("hr");
  const showAccess = can("users");

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <nav aria-label="Admin" className="contents">
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <Link
                href="/admin"
                onClick={close}
                className="flex h-11 items-center gap-2 rounded-md px-2"
              >
                <LogoImage className="h-[22px]" />
                <span className="sr-only">{site.name}</span>
                <span className="text-xs font-medium text-muted-foreground">Admin</span>
              </Link>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          {showContact ? (
            <SidebarGroup>
              <SidebarGroupLabel>Contact</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {can("enquiries") ? (
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        isActive={pathname === "/admin"}
                        tooltip="Enquiries"
                        render={<Link href="/admin" onClick={close} aria-current={pathname === "/admin" ? "page" : undefined} />}
                      >
                        <InboxIcon />
                        <span>Enquiries</span>
                      </SidebarMenuButton>
                      {open > 0 ? <SidebarMenuBadge>{open}</SidebarMenuBadge> : null}
                    </SidebarMenuItem>
                  ) : null}
                  {can("applications") ? (
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        isActive={pathname.startsWith(APPLICATIONS)}
                        tooltip="Applications"
                        render={<Link href={APPLICATIONS} onClick={close} aria-current={pathname.startsWith(APPLICATIONS) ? "page" : undefined} />}
                      >
                        <FileUserIcon />
                        <span>Applications</span>
                      </SidebarMenuButton>
                      {newApplications > 0 ? <SidebarMenuBadge>{newApplications}</SidebarMenuBadge> : null}
                    </SidebarMenuItem>
                  ) : null}
                  {can("campaigns") ? (
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        isActive={pathname.startsWith("/admin/campaigns")}
                        tooltip="Email campaigns"
                        render={<Link href="/admin/campaigns" onClick={close} aria-current={pathname.startsWith("/admin/campaigns") ? "page" : undefined} />}
                      >
                        <MailIcon />
                        <span>Email campaigns</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ) : null}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ) : null}
          {visibleContent.length > 0 ? (
            <SidebarGroup>
              <SidebarGroupLabel>Content</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {visibleContent.map(({ href, label, icon: Icon }) => {
                    // Applications live under /admin/careers but have their own entry above.
                    const active = pathname.startsWith(href) && !pathname.startsWith(APPLICATIONS);
                    return (
                      <SidebarMenuItem key={href}>
                        <SidebarMenuButton
                          isActive={active}
                          tooltip={label}
                          render={<Link href={href} onClick={close} aria-current={active ? "page" : undefined} />}
                        >
                          <Icon />
                          <span>{label}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ) : null}
          {showHr ? (
            <SidebarGroup>
              <SidebarGroupLabel>HR</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      isActive={pathname === "/admin/hr"}
                      tooltip="Employees"
                      render={<Link href="/admin/hr" onClick={close} aria-current={pathname === "/admin/hr" ? "page" : undefined} />}
                    >
                      <IdCardIcon />
                      <span>Employees</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      isActive={pathname.startsWith("/admin/hr/offers")}
                      tooltip="Offer letters"
                      render={<Link href="/admin/hr/offers" onClick={close} aria-current={pathname.startsWith("/admin/hr/offers") ? "page" : undefined} />}
                    >
                      <FileSignatureIcon />
                      <span>Offer letters</span>
                    </SidebarMenuButton>
                    {signedOffers > 0 ? <SidebarMenuBadge>{signedOffers}</SidebarMenuBadge> : null}
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ) : null}
          {showAccess ? (
            <SidebarGroup>
              <SidebarGroupLabel>Access</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {accessLinks.map(({ href, label, icon: Icon }) => {
                    const active = pathname.startsWith(href);
                    return (
                      <SidebarMenuItem key={href}>
                        <SidebarMenuButton
                          isActive={active}
                          tooltip={label}
                          render={<Link href={href} onClick={close} aria-current={active ? "page" : undefined} />}
                        >
                          <Icon />
                          <span>{label}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ) : null}
          <SidebarGroup className="mt-auto">
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip="View site"
                    render={
                      <Link href="/" target="_blank" rel="noopener noreferrer" />
                    }
                  >
                    <ExternalLinkIcon />
                    <span>View site</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <form action={logout}>
                <SidebarMenuButton type="submit" tooltip="Log out">
                  <LogOutIcon />
                  <span>Log out</span>
                </SidebarMenuButton>
              </form>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </nav>
    </Sidebar>
  );
}
