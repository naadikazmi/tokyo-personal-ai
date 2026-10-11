import { StyleSheet, View } from "react-native";
import { SegmentedTabs } from "../components/ui/SegmentedTabs";
import { PersistentMemoriesScreen } from "./PersistentMemoriesScreen";
import { ClipboardScreen } from "./ClipboardScreen";
import type { AppTab } from "../types/app";
export function MemoriesScreen({
  userId,
  emergencyLocked = false,
  onNavigate = () => {},
  tab = "memories",
  onTabChange = () => {},
}: {
  userId: string;
  emergencyLocked?: boolean;
  onNavigate?: (tab: AppTab) => void;
  tab?: "memories" | "clipboard";
  onTabChange?: (tab: "memories" | "clipboard") => void;
}) {
  return (
    <View style={styles.root}>
      <SegmentedTabs
        items={[
          { id: "memories", label: "Persistent Memories" },
          { id: "clipboard", label: "Clipboard Stream" },
        ]}
        value={tab}
        onChange={onTabChange}
      />
      <View style={styles.content}>
        {tab === "memories" ? (
          <PersistentMemoriesScreen userId={userId} />
        ) : (
          <ClipboardScreen
            userId={userId}
            emergencyLocked={emergencyLocked}
            onNavigate={onNavigate}
          />
        )}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0 },
  content: { flex: 1, minHeight: 0 },
});
