import { StyleSheet, View } from "react-native";
import { SegmentedTabs } from "../components/ui/SegmentedTabs";
import type { WorkspaceTab } from "../lib/navigation";
import { NotesScreen } from "./NotesScreen";
import { PdfNotesScreen } from "./PdfNotesScreen";
import { PlannerScreen } from "./PlannerScreen";
export function WorkspaceScreen({
  emergencyLocked,
  userId,
  tab = "notes",
  onTabChange = () => {},
  newNoteRequest = 0,
  onNewNoteHandled,
}: {
  emergencyLocked: boolean;
  userId: string;
  tab?: WorkspaceTab;
  onTabChange?: (tab: WorkspaceTab) => void;
  newNoteRequest?: number;
  onNewNoteHandled?: () => void;
}) {
  return (
    <View style={styles.root}>
      <SegmentedTabs
        items={[
          { id: "notes", label: "Notes" },
          { id: "pdf", label: "PDF Studio" },
          { id: "planner", label: "Planner" },
        ]}
        value={tab}
        onChange={onTabChange}
      />
      <View style={styles.content}>
        {tab === "notes" ? (
          <NotesScreen
            userId={userId}
            newNoteRequest={newNoteRequest}
            onNewNoteHandled={onNewNoteHandled}
          />
        ) : tab === "pdf" ? (
          <PdfNotesScreen emergencyLocked={emergencyLocked} userId={userId} />
        ) : (
          <PlannerScreen userId={userId} />
        )}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0 },
  content: { flex: 1, minHeight: 0 },
});
