import { useState } from "react";
import { useNavigate, useLocation, Navigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../App";
import { Lock, Mail, Loader2, AlertCircle, Eye, EyeOff } from "lucide-react";
import { motion } from "motion/react";
import { cn } from "../lib/utils";

export default function Login() {
  const { user, isAdmin } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const navigate = useNavigate();
  const location = useLocation();
  const rawFrom = location.state?.from?.pathname;
  const from =
    rawFrom && rawFrom !== "/" && rawFrom !== "/login"
      ? rawFrom
      : "/admin/dashboard";

  if (user && isAdmin) {
    return <Navigate to={from} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError("Mohon masukkan email dan kata sandi admin.");
      return;
    }

    if (
      !import.meta.env.VITE_SUPABASE_URL ||
      !import.meta.env.VITE_SUPABASE_ANON_KEY
    ) {
      setError(
        "Konfigurasi Supabase belum diatur pada environment variables."
      );
      return;
    }

    setLoading(true);
    setError("");

    try {
      const { error: loginError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (loginError) {
        const msg = (loginError.message || "").toLowerCase();
        if (msg.includes("invalid login credentials")) {
          setError(
            "Email atau kata sandi salah. Pastikan akun admin sudah terdaftar di Supabase Auth."
          );
        } else if (msg.includes("email not confirmed")) {
          setError(
            "Email admin belum dikonfirmasi. Silakan cek kotak masuk atau aktifkan akun di Supabase."
          );
        } else if (msg.includes("too many requests")) {
          setError(
            "Terlalu banyak percobaan masuk. Tunggu beberapa saat lalu coba lagi."
          );
        } else {
          setError(loginError.message || "Gagal masuk. Silakan coba lagi.");
        }
        return;
      }

      setTimeout(() => navigate(from, { replace: true }), 150);
    } catch {
      setError("Gagal terhubung ke server autentikasi. Periksa koneksi Anda.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[82vh] flex items-center justify-center px-4 sm:px-6 bg-[#F8F4EE]">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full bg-[#FFFEFC] rounded-xl shadow-[0_20px_52px_rgba(34,5,16,0.09)] p-8 border border-[#DFD5C8] ring-1 ring-[#C59B52]/20"
      >
        <div className="text-center mb-8">
          <div className="w-14 h-14 bg-[#F5E8EC] border border-[#E4C9D2] rounded-xl flex items-center justify-center mx-auto mb-4">
            <Lock className="w-6 h-6 text-[#5E0D2B]" />
          </div>
          <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#9E732F] mb-1">
            Otorisasi Pengelola
          </p>
          <h2 className="font-serif text-3xl font-semibold text-[#1C1518]">
            Masuk Admin
          </h2>
          <p className="text-sm text-[#5A4C52] mt-1">
            Portal pengelola direktori Bizga
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="bg-[#FDF2F2] text-[#A92828] p-4 rounded-lg text-xs font-semibold flex items-center gap-2 border border-[#FADDDD]">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#5A4C52] ml-0.5">
              Email
            </label>
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7A6B71]" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@bizga.com"
                className="w-full pl-11 pr-4 py-3.5 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] text-sm font-medium text-[#1C1518] transition-colors"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#5A4C52] ml-0.5">
              Kata Sandi
            </label>
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7A6B71]" />
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                className="w-full pl-11 pr-11 py-3.5 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] text-sm font-medium text-[#1C1518] transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-[#7A6B71] hover:text-[#5E0D2B] transition-colors cursor-pointer"
                aria-label={
                  showPassword
                    ? "Sembunyikan kata sandi"
                    : "Tampilkan kata sandi"
                }
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className={cn(
              "w-full py-3.5 bg-[#5E0D2B] text-[#F8F4EE] font-semibold text-sm rounded-lg border border-[#C59B52]/30 shadow-[0_6px_18px_rgba(34,5,16,0.18)] hover:bg-[#3D071B] transition-all flex items-center justify-center gap-2 cursor-pointer",
              loading && "opacity-50 cursor-not-allowed"
            )}
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Masuk"}
          </button>
        </form>

        <p className="mt-8 text-center text-xs text-[#685A60] border-t border-[#DFD5C8] pt-5">
          Bizga © 2026 Admin Portal
        </p>
      </motion.div>
    </div>
  );
}
