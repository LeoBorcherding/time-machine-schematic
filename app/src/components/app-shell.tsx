import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { appConfig } from "@/app.config";
import { AppIcon } from "@/components/app-icon";
import { AppearanceButton } from "@/components/appearance-picker";
import { BackendBadge } from "@/components/backend-badge";
import {
  Activity,
  Archive,
  Bot,
  Brain,
  FileCode,
  FileSearch,
  FileText,
  Gauge,
  ImageIcon,
  LayoutDashboard,
  type LucideIcon,
  MessageSquare,
  NotebookPen,
  PanelLeft,
  PanelRight,
  Settings,
  Shapes,
  Sparkles,
  Wrench,
} from "@/components/icons";
import { GlobalShortcuts } from "@/components/shortcuts";
import { IconButton } from "@/components/ui/icon-button";
import { InspectorHost, useInspector } from "@/components/ui/inspector";
import { PageHeader } from "@/components/ui/page-header";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarItem,
  SidebarLabel,
} from "@/components/ui/sidebar";
import { WindowControls } from "@/components/window-controls";
import { shortcutKeys } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { useSettings } from "@/stores/settings";

type NavItem = { to: string; label: string; icon: LucideIcon };

// The Plot workspace comes first: it is where every plot in the app lives.
const NAV: { label: string; items: NavItem[] }[] = [
  {
    label: "Workspace",
    items: [
      { to: "/plot", label: "Plot workspace", icon: Gauge },
      { to: "/gallery", label: "Gallery", icon: ImageIcon },
      { to: "/", label: "Home", icon: LayoutDashboard },
    ],
  },
  {
    label: "Research",
    items: [
      { to: "/research", label: "Temporal research", icon: Brain },
      { to: "/research/originals", label: "Original pages", icon: FileText },
      { to: "/research/archive", label: "Research archive", icon: Archive },
    ],
  },
  {
    label: "Agent & chat",
    items: [
      { to: "/chat", label: "Chat", icon: MessageSquare },
      { to: "/agent", label: "Agent entities", icon: Bot },
    ],
  },
  {
    label: "Papers & writing",
    items: [
      { to: "/papers", label: "Paper library", icon: FileSearch },
      { to: "/latex", label: "LaTeX papers", icon: FileCode },
      { to: "/notes", label: "Notes", icon: NotebookPen },
    ],
  },
  {
    label: "System",
    items: [
      { to: "/jobs", label: "Jobs", icon: Activity },
      { to: "/settings", label: "Settings", icon: Settings },
      // Dev tools, left out of release builds (see routes/ui.tsx, prototype.tsx and plot-lab.tsx).
      ...(import.meta.env.DEV
        ? [
            { to: "/ui", label: "Components", icon: Shapes },
            { to: "/prototype", label: "Prototype", icon: Sparkles },
            { to: "/plot-lab", label: "Engine demo", icon: Wrench },
          ]
        : []),
    ],
  },
];

const ROUTES = NAV.flatMap((g) => g.items.map((n) => n.to));

const chrome = typeof document !== "undefined" ? document.documentElement.dataset.titlebar : undefined;

export function AppShell() {
  const collapsed = useSettings((s) => s.sidebarCollapsed);
  const toggleSidebar = useSettings((s) => s.toggleSidebar);
  const inspectorOpen = useSettings((s) => s.inspectorOpen);
  const toggleInspector = useSettings((s) => s.toggleInspector);
  const hasInspector = useInspector((s) => s.count > 0);
  // The Plot workspace's inspector holds formulas and a symbol key, so it gets more room.
  const plotPage = useRouterState({ select: (s) => s.location.pathname === "/plot" });

  return (
    <div className="relative flex h-full">
      {/* The title bar band: drag the window from anywhere along the top. */}
      <div
        data-tauri-drag-region
        className="absolute inset-x-0 top-0 z-sticky flex h-(--titlebar-h) justify-end"
      >
        {hasInspector && (
          <IconButton
            size="sm"
            className="my-auto mr-2"
            label={inspectorOpen ? "Hide inspector" : "Show inspector"}
            shortcut={shortcutKeys("toggle-inspector")}
            icon={<PanelRight />}
            onClick={toggleInspector}
          />
        )}
        {chrome === "custom" && <WindowControls />}
      </div>
      <GlobalShortcuts routes={ROUTES} />
      <Sidebar collapsed={collapsed}>
        <SidebarHeader>
          <AppIcon className="size-7 shrink-0" />
          <SidebarLabel className="text-sm font-semibold">{appConfig.name}</SidebarLabel>
        </SidebarHeader>
        <SidebarContent>
          {NAV.map((g) => (
            <SidebarGroup key={g.label} label={g.label}>
              {g.items.map(({ to, label, icon: Icon }) => (
                <SidebarItem
                  key={to}
                  render={<Link to={to} activeOptions={{ exact: to === "/" }} />}
                  icon={<Icon />}
                  label={label}
                />
              ))}
            </SidebarGroup>
          ))}
        </SidebarContent>
        <SidebarFooter>
          <BackendBadge compact={collapsed} />
          <AppearanceButton className={collapsed ? "size-8" : "ml-auto size-8"} />
          <IconButton
            className="size-8"
            label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            shortcut={shortcutKeys("toggle-sidebar")}
            icon={<PanelLeft />}
            onClick={toggleSidebar}
          />
        </SidebarFooter>
      </Sidebar>
      <div className="flex min-w-0 flex-1 flex-col pt-(--titlebar-h)">
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
      <InspectorHost className={plotPage ? "w-[22rem]" : undefined} />
    </div>
  );
}

export function Page({
  title,
  description,
  actions,
  wide,
  children,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  /** Use the full window width (plot pages). */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn("mx-auto flex flex-col gap-6 px-8 py-8", wide ? "max-w-none" : "max-w-5xl")}>
      <PageHeader title={title} description={description} actions={actions} />
      {children}
    </div>
  );
}
