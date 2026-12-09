import { useState, useEffect } from "react";
import { LogOut } from "lucide-react";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Sidebar from "./layout/Sidebar";
import Navbar from "./components/Navbar";
import Events from "./pages/Events";
import Upload from "./components/Upload";
import Analytics from "./pages/Analytics";
import Files from "./pages/Files";
import ActivityLogs from "./pages/ActivityLogs";
import AdminChat from "./components/AdminChat";
import UserManagement from "./pages/UserManagement";

export default function App() {
  const [auth, setAuth] = useState(() => {
    try {
      const saved = localStorage.getItem("nmit_admin_auth");
      return saved ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });
  const [page, setPage] = useState("dashboard");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isDark, setIsDark] = useState(() => {
    return localStorage.getItem("admin-theme") === "dark";
  });

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("admin-theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("admin-theme", "light");
    }
  }, [isDark]);

  const handleLogout = () => {
    setShowLogoutModal(true);
  };

  const confirmLogout = () => {
    localStorage.removeItem("nmit_admin_auth");
    localStorage.removeItem("user_role");
    setAuth(false);
    setPage("dashboard");
    setSearch("");
    setShowLogoutModal(false);
  };

  const handleGlobalSearch = (val) => {
    setSearch(val);
    if (val.trim() && page !== "events") {
      setPage("events");
    }
  };

  if (!auth) return <Login setAuth={setAuth} />;

  const renderPage = () => {
    switch (page) {
      case "dashboard":
        return <Dashboard setPage={setPage} auth={auth} />;
      case "upload":
        return <Upload auth={auth} />;
      case "events":
        return <Events search={search} setSearch={handleGlobalSearch} auth={auth} />;
      case "analytics":
        return <Analytics auth={auth} />;
      case "files":
        return <Files auth={auth} />;
      case "logs":
        return <ActivityLogs auth={auth} />;
      case "users":
        return auth?.role === "super-admin" ? (
          <UserManagement auth={auth} />
        ) : (
          <Dashboard setPage={setPage} auth={auth} />
        );
      default:
        return <Dashboard setPage={setPage} auth={auth} />;
    }
  };

  return (
    <div className="flex bg-main min-h-screen text-text-main transition-colors duration-200">
      {/* Responsive Sidebar */}
      <Sidebar
        setPage={setPage}
        currentPage={page}
        onLogout={handleLogout}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        auth={auth}
      />

      {/* Overlay for mobile sidebar */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-[#17063E]/45 backdrop-blur-sm z-40 lg:hidden animate-fade-in"
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Global Logout Confirmation Modal */}
      {showLogoutModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-[#17063E]/50 backdrop-blur-sm animate-fade-in"
            onClick={() => setShowLogoutModal(false)}
          />
          <div className="relative bg-card rounded-2xl shadow-2xl p-6 w-full max-w-xs animate-scale-in border border-main">
            <div className="w-12 h-12 bg-red-50 dark:bg-red-500/10 rounded-2xl flex items-center justify-center mb-4 mx-auto text-red-500">
              <LogOut className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-text-main text-center">Logout</h3>
            <p className="text-sm text-muted text-center mt-1">
              Are you sure you want to end your session?
            </p>

            <div className="grid grid-cols-2 gap-3 mt-6">
              <button
                type="button"
                onClick={() => setShowLogoutModal(false)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button type="button" onClick={confirmLogout} className="btn-danger">
                Logout
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <Navbar
          onMenuClick={() => setIsSidebarOpen(true)}
          search={search}
          setSearch={handleGlobalSearch}
          onLogout={handleLogout}
          currentPage={page}
          setPage={setPage}
          isDark={isDark}
          setIsDark={setIsDark}
          auth={auth}
        />

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 pb-24 custom-scrollbar">
          <div key={page} className="max-w-7xl mx-auto animate-slide-up">
            {renderPage()}
          </div>
        </main>
      </div>

      {/* Persistent Floating Admin AI Assistant */}
      <AdminChat auth={auth} />
    </div>
  );
}
