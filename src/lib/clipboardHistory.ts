import AsyncStorage from "@react-native-async-storage/async-storage";
import { newId } from "./localDemo";
export type ClipboardEntry = { id: string; text: string; created_at: string };
const key = (userId: string) => `tokyo:${userId}:clipboard-history`;
export async function getClipboardHistory(
  userId: string,
): Promise<ClipboardEntry[]> {
  const raw = await AsyncStorage.getItem(key(userId));
  try {
    const entries = JSON.parse(raw || "[]");
    return Array.isArray(entries)
      ? entries
          .filter(
            (entry) =>
              typeof entry.id === "string" && typeof entry.text === "string",
          )
          .slice(0, 50)
      : [];
  } catch {
    return [];
  }
}
export async function captureClipboard(userId: string, text: string) {
  const entries = await getClipboardHistory(userId);
  if (!text.trim()) return entries;
  const next = [
    {
      id: newId(),
      text: text.slice(0, 40000),
      created_at: new Date().toISOString(),
    },
    ...entries.filter((entry) => entry.text !== text),
  ].slice(0, 50);
  await AsyncStorage.setItem(key(userId), JSON.stringify(next));
  return next;
}
export async function clearClipboardHistory(userId: string) {
  await AsyncStorage.removeItem(key(userId));
}
