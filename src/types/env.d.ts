declare namespace NodeJS {
  interface ProcessEnv {
    EXPO_PUBLIC_SUPABASE_URL?: string;
    EXPO_PUBLIC_SUPABASE_ANON_KEY?: string;
    EXPO_PUBLIC_ENABLE_GOOGLE_OAUTH?: string;
  }
}

interface Window {
  tokyoDesktop?: {
    getSession: () => Promise<{ token: string } | null>;
    chooseFolder: () => Promise<{ canceled: boolean; path?: string }>;
    choosePdf: () => Promise<{ canceled: boolean; path?: string }>;
  };
}
