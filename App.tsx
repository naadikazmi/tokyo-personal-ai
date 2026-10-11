import "react-native-url-polyfill/auto";
import { lazy, Suspense, useEffect, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { StatusBar } from "expo-status-bar";
import type { Session } from "@supabase/supabase-js";
import { ErrorBoundary } from "./src/components/ErrorBoundary";
import { DesktopSidebar } from "./src/components/layout/DesktopSidebar";
import { TabBar } from "./src/components/layout/TabBar";
import { TopBar } from "./src/components/layout/TopBar";
import {
  CommandPalette,
  type Command,
} from "./src/components/ui/CommandPalette";
import { SegmentedTabs } from "./src/components/ui/SegmentedTabs";
import { LoadingState } from "./src/components/ui/LoadingState";
import { syncUserProfile } from "./src/lib/auth";
import { logActivity } from "./src/lib/activity";
import {
  clearLocalAppSession,
  demoUser,
  getLocalAppSession,
  getLocalEmergencyLock,
  getLocalUserSettings,
  saveLocalAppSession,
} from "./src/lib/localDemo";
import { confirmAction, notifyUser } from "./src/lib/dialogs";
import { applyEmergencyLockPermissions } from "./src/lib/permissions";
import { getSecurityState } from "./src/lib/api";
import { stopVoice } from "./src/lib/voice";
import { colors } from "./src/lib/theme";
import {
  resolveRoute,
  type AgentMode,
  type Hub,
  type WorkspaceTab,
  type SettingsSection,
} from "./src/lib/navigation";
import { getSupabase, isSupabaseConfigured } from "./src/lib/supabase";
import { AuthScreen } from "./src/screens/AuthScreen";
import { ResetPasswordScreen } from "./src/screens/ResetPasswordScreen";
import type { AppTab, AvatarState } from "./src/types/app";
const ChatScreen = lazy(() =>
  import("./src/screens/ChatScreen").then((module) => ({
    default: module.ChatScreen,
  })),
);
const WorkspaceScreen = lazy(() =>
  import("./src/screens/WorkspaceScreen").then((module) => ({
    default: module.WorkspaceScreen,
  })),
);
const MemoriesScreen = lazy(() =>
  import("./src/screens/MemoriesScreen").then((module) => ({
    default: module.MemoriesScreen,
  })),
);
const SettingsScreen = lazy(() =>
  import("./src/screens/SettingsScreen").then((module) => ({
    default: module.SettingsScreen,
  })),
);
const ResearchScreen = lazy(() =>
  import("./src/screens/ResearchScreen").then((module) => ({
    default: module.ResearchScreen,
  })),
);
const StudyModeScreen = lazy(() =>
  import("./src/screens/StudyModeScreen").then((module) => ({
    default: module.StudyModeScreen,
  })),
);
export default function App() {
  return (
    <ErrorBoundary>
      <TokyoApp />
    </ErrorBoundary>
  );
}
function TokyoApp() {
  const { width } = useWindowDimensions();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [demo, setDemo] = useState(false);
  const [hub, setHub] = useState<Hub>("chat");
  const [mode, setMode] = useState<AgentMode>("normal");
  const [workspace, setWorkspace] = useState<WorkspaceTab>("notes");
  const [memory, setMemory] = useState<"memories" | "clipboard">("memories");
  const [settingsSection, setSettingsSection] =
    useState<SettingsSection>("preferences");
  const [locked, setLocked] = useState(false);
  const [name, setName] = useState("Tokyo");
  const [avatarVisible, setAvatarVisible] = useState(true);
  const [avatarAnimation, setAvatarAnimation] = useState(true);
  const [avatarState, setAvatarState] = useState<AvatarState>("idle");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [newChatRequest, setNewChatRequest] = useState(0);
  const [clearHistoryRequest, setClearHistoryRequest] = useState(0);
  const [newNoteRequest, setNewNoteRequest] = useState(0);
  const [recovery, setRecovery] = useState(
    () =>
      typeof window !== "undefined" &&
      window.location.pathname === "/reset-password",
  );
  const navigate = (tab: AppTab) => {
    const route = resolveRoute(tab);
    setHub(route.hub);
    if (route.mode) setMode(route.mode);
    if (route.workspace) setWorkspace(route.workspace);
    if (route.memory) setMemory(route.memory);
    if (route.settings) setSettingsSection(route.settings);
  };
  useEffect(() => {
    const restoreDemo = async () => {
      const saved = await getLocalAppSession();
      if (saved?.mode === "demo") {
        setDemo(true);
        navigate(saved.activeTab);
      }
    };
    const supabase = getSupabase();
    if (!isSupabaseConfigured || !supabase) {
      void restoreDemo().finally(() => setLoading(false));
      return;
    }
    void supabase.auth
      .getSession()
      .then(async ({ data }) => {
        setSession(data.session);
        if (data.session?.user) void syncUserProfile(data.session.user);
        else await restoreDemo();
      })
      .catch((error) => console.warn("Session restore failed", error.message))
      .finally(() => setLoading(false));
    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, next) => {
        setSession(next);
        if (next?.user) void syncUserProfile(next.user);
        if (event === "PASSWORD_RECOVERY") {
          setRecovery(true);
          setDemo(false);
        }
        if (event === "SIGNED_IN") {
          setDemo(false);
          setHub("chat");
        }
      },
    );
    return () => listener.subscription.unsubscribe();
  }, []);
  const activeUser = !demo && session?.user ? session.user : demoUser;
  useEffect(() => {
    if (!demo && !session?.user) return;
    getSecurityState()
      .then((state) => setLocked(state.locked))
      .catch(() => getLocalEmergencyLock(activeUser.id).then(setLocked));
    getLocalUserSettings(activeUser.id).then((value) => {
      setName(value.assistant_name);
      setAvatarVisible(value.avatar_visible ?? true);
      setAvatarAnimation(value.avatar_animation ?? true);
    });
    void logActivity(activeUser.id, "app_opened");
  }, [demo, session?.user?.id]);
  useEffect(() => {
    if (demo) void saveLocalAppSession({ mode: "demo", activeTab: hub });
  }, [demo, hub]);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const listener = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", listener, true);
    return () => window.removeEventListener("keydown", listener, true);
  }, []);
  const resetPath = () => {
    if (typeof window !== "undefined") window.history.replaceState({}, "", "/");
    setRecovery(false);
  };
  const signOut = async () => {
    if (demo) {
      setDemo(false);
      setHub("chat");
      await clearLocalAppSession();
      return;
    }
    const { error } = await getSupabase()!.auth.signOut();
    if (error) notifyUser("Could not log out", error.message);
    else setHub("chat");
  };
  const toggleLock = async () => {
    if (
      locked &&
      !(await confirmAction(
        "Unlock Tokyo?",
        "Sensitive permissions stay off until manually restored.",
        "Unlock",
      ))
    )
      return;
    stopVoice();
    if (!locked) setLocked(true);
    try {
      await applyEmergencyLockPermissions(activeUser.id, !locked);
      setLocked(!locked);
      await logActivity(
        activeUser.id,
        locked ? "emergency_lock_disabled" : "emergency_lock_enabled",
      );
    } catch (error) {
      notifyUser(
        locked ? "Unlock failed" : "Local lock active",
        error instanceof Error
          ? error.message
          : "The API could not confirm its lock.",
      );
    }
  };
  const commands: Command[] = [
    ...(["chat", "workspace", "memory", "settings"] as const).map((item) => ({
      id: item,
      label: item[0].toUpperCase() + item.slice(1),
      group: "Navigate",
      run: () => navigate(item),
    })),
    ...(["normal", "coding", "research", "study"] as const).map((item) => ({
      id: `mode-${item}`,
      label: `${item[0].toUpperCase() + item.slice(1)} mode`,
      group: "Agent",
      run: () => {
        setHub("chat");
        setMode(item);
      },
    })),
    {
      id: "new-chat",
      label: "New Chat",
      group: "Action",
      run: () => {
        setHub("chat");
        setMode("normal");
        setNewChatRequest((value) => value + 1);
      },
    },
    {
      id: "new-note",
      label: "New Note",
      group: "Action",
      run: () => {
        setHub("workspace");
        setWorkspace("notes");
        setNewNoteRequest((value) => value + 1);
      },
    },
    {
      id: "lock",
      label: locked ? "Unlock Tokyo" : "Lock Tokyo",
      group: "Security",
      run: () => {
        void toggleLock();
      },
    },
    {
      id: "clear-history",
      label: "Clear History",
      group: "Action",
      run: () => {
        setHub("chat");
        setMode("normal");
        setClearHistoryRequest((value) => value + 1);
      },
    },
    {
      id: "file-workspace",
      label: "Device File Workspace",
      group: "Settings",
      run: () => {
        setHub("settings");
        setSettingsSection("files");
      },
    },
  ];
  if (loading)
    return (
      <View style={styles.center}>
        <LoadingState label="Starting Tokyo" />
      </View>
    );
  if (recovery)
    return (
      <ResetPasswordScreen
        session={session}
        onBackToLogin={resetPath}
        onComplete={() => {
          resetPath();
          setDemo(false);
          setHub("chat");
        }}
      />
    );
  if (!demo && !session?.user)
    return (
      <AuthScreen
        onDemoContinue={async () => {
          setDemo(true);
          setHub("chat");
          await saveLocalAppSession({ mode: "demo", activeTab: "chat" });
        }}
      />
    );
  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.shell}>
        {width >= 768 && (
          <DesktopSidebar
            active={hub}
            onChange={navigate}
            onCommands={() => setPaletteOpen(true)}
          />
        )}
        <View style={styles.main}>
          <TopBar
            assistantName={name}
            avatarState={locked ? "warning" : avatarState}
            avatarAnimation={avatarAnimation}
            avatarVisible={avatarVisible}
            emergencyLocked={locked}
            onToggleEmergencyLock={toggleLock}
            onSignOut={signOut}
            signOutLabel={demo ? "Exit demo" : "Log out"}
            onCommands={() => setPaletteOpen(true)}
          />
          <View style={styles.content}>
            <Suspense fallback={<LoadingState label="Opening workspace" />}>
              {hub === "chat" ? (
                <View style={styles.content}>
                  <SegmentedTabs
                    items={[
                      { id: "normal", label: "Normal" },
                      { id: "coding", label: "Coding" },
                      { id: "research", label: "Research" },
                      { id: "study", label: "Study" },
                    ]}
                    value={mode}
                    onChange={setMode}
                  />
                  <View style={styles.content}>
                    {mode === "research" ? (
                      <ResearchScreen
                        emergencyLocked={locked}
                        userId={activeUser.id}
                      />
                    ) : mode === "study" ? (
                      <StudyModeScreen userId={activeUser.id} />
                    ) : (
                      <ChatScreen
                        emergencyLocked={locked}
                        onAvatarStateChange={setAvatarState}
                        onNavigate={navigate}
                        userId={activeUser.id}
                        mode={mode}
                        onModeChange={setMode}
                        newChatRequest={newChatRequest}
                        clearHistoryRequest={clearHistoryRequest}
                        onCommandHandled={(command) =>
                          command === "new"
                            ? setNewChatRequest(0)
                            : setClearHistoryRequest(0)
                        }
                        avatarVisible={avatarVisible}
                        avatarAnimated={avatarAnimation}
                      />
                    )}
                  </View>
                </View>
              ) : hub === "workspace" ? (
                <WorkspaceScreen
                  emergencyLocked={locked}
                  userId={activeUser.id}
                  tab={workspace}
                  onTabChange={setWorkspace}
                  newNoteRequest={newNoteRequest}
                  onNewNoteHandled={() => setNewNoteRequest(0)}
                />
              ) : hub === "memory" ? (
                <MemoriesScreen
                  userId={activeUser.id}
                  emergencyLocked={locked}
                  onNavigate={navigate}
                  tab={memory}
                  onTabChange={setMemory}
                />
              ) : (
                <SettingsScreen
                  emergencyLocked={locked}
                  onNavigate={navigate}
                  section={settingsSection}
                  onSettingsSaved={(value) => {
                    setName(value.assistant_name);
                    setAvatarVisible(value.avatar_visible ?? true);
                    setAvatarAnimation(value.avatar_animation ?? true);
                  }}
                  onSignOut={signOut}
                  onToggleEmergencyLock={toggleLock}
                  userEmail={activeUser.email || "Signed in"}
                  userId={activeUser.id}
                />
              )}
            </Suspense>
          </View>
          {width < 768 && <TabBar active={hub} onChange={navigate} />}
        </View>
      </View>
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        commands={commands}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  shell: { flex: 1, flexDirection: "row", width: "100%" },
  main: { flex: 1, minWidth: 0, minHeight: 0 },
  content: { flex: 1, minWidth: 0, minHeight: 0 },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.background,
  },
});
