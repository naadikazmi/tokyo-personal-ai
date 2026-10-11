import type { AppTab } from "../types/app";
export type Hub = "chat" | "workspace" | "memory" | "settings";
export type AgentMode = "normal" | "coding" | "research" | "study";
export type WorkspaceTab = "notes" | "pdf" | "planner";
export type SettingsSection =
  | "preferences"
  | "permissions"
  | "logs"
  | "files"
  | "avatar";
export function resolveRoute(tab: AppTab | string): {
  hub: Hub;
  mode?: AgentMode;
  workspace?: WorkspaceTab;
  memory?: "memories" | "clipboard";
  settings?: SettingsSection;
} {
  if (tab === "coding" || tab === "research" || tab === "study")
    return { hub: "chat", mode: tab };
  if (tab === "notes" || tab === "pdfNotes" || tab === "planner")
    return { hub: "workspace", workspace: tab === "pdfNotes" ? "pdf" : tab };
  if (tab === "memories" || tab === "memory" || tab === "clipboard")
    return {
      hub: "memory",
      memory: tab === "clipboard" ? "clipboard" : "memories",
    };
  if (tab === "permissions" || tab === "logs" || tab === "avatar")
    return { hub: "settings", settings: tab };
  if (tab === "workspace" || tab === "settings") return { hub: tab };
  return { hub: "chat", mode: "normal" };
}
