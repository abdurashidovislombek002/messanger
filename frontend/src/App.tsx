import { useEffect } from "react";
import { AuthPage } from "./components/auth/AuthPage";
import { ChatApp } from "./components/chat/ChatApp";
import { Spinner } from "./components/ui/Spinner";
import { useCurrentUser } from "./hooks/useAuth";
import { connectSocket } from "./lib/socket";
import { useAuthStore } from "./store/auth";
import { applyTheme, useUiStore } from "./store/ui";

export default function App() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const accessToken = useAuthStore((state) => state.accessToken);
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const theme = useUiStore((state) => state.theme);

  const me = useCurrentUser(isAuthenticated);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    connectSocket(isAuthenticated ? accessToken : null);
  }, [isAuthenticated, accessToken]);

  useEffect(() => {
    if (me.data) setUser(me.data);
  }, [me.data, setUser]);

  if (!isAuthenticated) return <AuthPage />;

  if (!user) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-50 dark:bg-[#0e1621]">
        <div className="flex flex-col items-center gap-3">
          <Spinner size="lg" />
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading your chats…</p>
        </div>
      </div>
    );
  }

  return <ChatApp />;
}
