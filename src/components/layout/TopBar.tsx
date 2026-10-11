import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { IconButton } from "../ui/IconButton";
import { TokyoModelStage } from "../avatar/TokyoModelStage";

import { TokyoAvatar } from "../avatar/TokyoAvatar";
import { colors, spacing } from "../../lib/theme";
import type { AvatarState } from "../../types/app";

type Props = {
  assistantName: string;
  avatarAnimation: boolean;
  avatarState: AvatarState;
  avatarVisible: boolean;
  emergencyLocked: boolean;
  onToggleEmergencyLock: () => void;
  onSignOut: () => void;
  signOutLabel: string;
  onCommands?: () => void;
};

export function TopBar({
  assistantName,
  avatarAnimation,
  avatarState,
  avatarVisible,
  emergencyLocked,
  onToggleEmergencyLock,
  onSignOut,
  signOutLabel,
  onCommands = () => {},
}: Props) {
  const [showAvatar, setShowAvatar] = useState(false);
  return (
    <View style={styles.header}>
      <View style={styles.brandLine}>
        {avatarVisible ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open avatar"
            onPress={() => setShowAvatar(true)}
          >
            <TokyoAvatar
              compact
              state={avatarState}
              animated={avatarAnimation}
            />
          </Pressable>
        ) : null}
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.title}>Tokyo Personal AI</Text>
        </View>
      </View>
      <View style={styles.actions}>
        {emergencyLocked ? (
          <Text style={{ color: colors.warning, fontSize: 12 }}>Locked</Text>
        ) : null}
        <IconButton
          icon="search-outline"
          label="Open command palette"
          onPress={onCommands}
        />
        <IconButton
          icon={emergencyLocked ? "lock-closed-outline" : "lock-open-outline"}
          label={emergencyLocked ? "Unlock Tokyo" : "Lock Tokyo"}
          onPress={onToggleEmergencyLock}
          danger={emergencyLocked}
        />
        <IconButton
          icon="log-out-outline"
          label={signOutLabel}
          onPress={onSignOut}
        />
      </View>
      <Modal
        visible={showAvatar && avatarVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAvatar(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "#00000088",
            alignItems: "flex-end",
          }}
        >
          <Pressable
            accessibilityLabel="Dismiss avatar"
            onPress={() => setShowAvatar(false)}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={{
              width: "100%",
              maxWidth: 350,
              height: "100%",
              padding: spacing.lg,
              backgroundColor: colors.surface,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Text style={{ color: colors.text, fontSize: 18 }}>
                {assistantName}
              </Text>
              <IconButton
                icon="close"
                label="Close avatar"
                onPress={() => setShowAvatar(false)}
              />
            </View>
            <TokyoModelStage state={avatarState} animated={avatarAnimation} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: spacing.md,
  },
  brandLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    flexShrink: 1,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
  },
  actions: {
    maxWidth: "100%",
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: spacing.sm,
  },
});
