import { ScrollView, StyleSheet, Text, View } from "react-native";
import { IconButton } from "../ui/IconButton";
import { PdfCanvas } from "./PdfCanvas";
import type { PdfPageText } from "../../types/app";
import { colors, spacing } from "../../lib/theme";
export function PdfViewer({
  pages,
  file,
  page,
  onPageChange,
}: {
  pages: PdfPageText[];
  file?: File;
  page: number;
  onPageChange: (page: number) => void;
}) {
  return (
    <View style={styles.viewer}>
      <View style={styles.toolbar}>
        <IconButton
          icon="chevron-back"
          label="Previous PDF page"
          disabled={page <= 1}
          onPress={() => onPageChange(page - 1)}
        />
        <Text style={styles.meta}>
          Page {page} of {pages.length}
          {!file ? " · Extracted text" : ""}
        </Text>
        <IconButton
          icon="chevron-forward"
          label="Next PDF page"
          disabled={page >= pages.length}
          onPress={() => onPageChange(page + 1)}
        />
      </View>
      <ScrollView
        style={{ maxHeight: 660 }}
        contentContainerStyle={{ padding: spacing.md }}
      >
        {file ? (
          <PdfCanvas file={file} page={page} />
        ) : (
          <Text selectable style={styles.page}>
            {pages.find((item) => item.page === page)?.text ||
              "No extractable text on this page."}
          </Text>
        )}
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  viewer: { flex: 1, minWidth: 0, borderWidth: 1, borderColor: colors.border },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  meta: { color: colors.muted, fontSize: 12 },
  page: {
    backgroundColor: "#FFFFFF",
    color: "#111827",
    padding: spacing.lg,
    minHeight: 460,
    lineHeight: 24,
    fontSize: 14,
  },
});
