import { Linking } from "react-native";
import { executeBackendAction } from "./api";
import { confirmAction, notifyUser } from "./dialogs";
import { safeLink } from "./markdown";

export async function openApprovedLink(url: string) {
  if (!safeLink(url)) {
    notifyUser(
      "Link blocked",
      "Only HTTP and HTTPS links without embedded credentials are allowed.",
    );
    return;
  }
  if (!(await confirmAction("Open link?", url, "Open"))) return;
  try {
    if (typeof window !== "undefined" && window.tokyoDesktop) {
      const result = await executeBackendAction("open_website", { url });
      if (!result.ok) throw new Error(result.message);
    } else {
      await Linking.openURL(url);
    }
  } catch (error) {
    notifyUser(
      "Could not open link",
      error instanceof Error ? error.message : "Opening this link failed.",
    );
  }
}
