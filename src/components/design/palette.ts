import {
  Activity, BellRing, Boxes, Clock, Cloud, Cog, Database, DoorOpen, Globe, HardDrive, Layers, ListOrdered, Lock, Monitor, Network,
  Search, Server, Smartphone, Split, StickyNote, Waves, Zap, type LucideIcon,
} from "lucide-react";

export interface PartDef {
  kind: string;
  label: string;
  icon: LucideIcon;
  color: string;
  group: string;
}

/** Building blocks for the diagram builder, grouped as they appear in the palette. */
export const PARTS: PartDef[] = [
  { kind: "client", label: "Web client", icon: Monitor, color: "#8b98a8", group: "Clients" },
  { kind: "mobile", label: "Mobile app", icon: Smartphone, color: "#8b98a8", group: "Clients" },

  { kind: "dns", label: "DNS", icon: Globe, color: "#4f9dff", group: "Edge" },
  { kind: "cdn", label: "CDN", icon: Network, color: "#4f9dff", group: "Edge" },
  { kind: "lb", label: "Load balancer", icon: Split, color: "#4f9dff", group: "Edge" },
  { kind: "gateway", label: "API gateway", icon: DoorOpen, color: "#4f9dff", group: "Edge" },
  { kind: "auth", label: "Auth / rate limiter", icon: Lock, color: "#4f9dff", group: "Edge" },

  { kind: "server", label: "Web server", icon: Server, color: "#7c5cff", group: "Compute" },
  { kind: "service", label: "Service", icon: Boxes, color: "#7c5cff", group: "Compute" },
  { kind: "worker", label: "Workers", icon: Cog, color: "#7c5cff", group: "Compute" },
  { kind: "scheduler", label: "Scheduler / cron", icon: Clock, color: "#7c5cff", group: "Compute" },

  { kind: "cache", label: "Cache", icon: Zap, color: "#d29922", group: "Data" },
  { kind: "sql", label: "SQL database", icon: Database, color: "#3fb950", group: "Data" },
  { kind: "nosql", label: "NoSQL store", icon: Layers, color: "#3fb950", group: "Data" },
  { kind: "blob", label: "Object storage", icon: HardDrive, color: "#3fb950", group: "Data" },
  { kind: "search", label: "Search index", icon: Search, color: "#3fb950", group: "Data" },

  { kind: "queue", label: "Message queue", icon: ListOrdered, color: "#f0883e", group: "Messaging" },
  { kind: "stream", label: "Stream (Kafka)", icon: Waves, color: "#f0883e", group: "Messaging" },
  { kind: "notify", label: "Notifications", icon: BellRing, color: "#f0883e", group: "Messaging" },

  { kind: "external", label: "Third-party API", icon: Cloud, color: "#8b98a8", group: "Other" },
  { kind: "monitor", label: "Monitoring / logs", icon: Activity, color: "#8b98a8", group: "Other" },
  { kind: "note", label: "Sticky note", icon: StickyNote, color: "#e3b341", group: "Other" },
];

export const PART_BY_KIND = new Map(PARTS.map((p) => [p.kind, p]));
export const PART_GROUPS = [...new Set(PARTS.map((p) => p.group))];
