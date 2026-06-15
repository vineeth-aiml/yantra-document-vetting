import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import banner from "../assets/banner.jpg";
import logo from "../assets/logo.png";
import CQAE_NAVY_logo from "../assets/CQAE_NAVY_logo.png";
import api from "../services/api";

export const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await api.post("/auth/login", { email, password });

      localStorage.setItem("token", res.data.token);
      localStorage.setItem("user", JSON.stringify(res.data.user));

      if (res.data.user.role === "Vendor") {
        navigate("/vendor");
      } else {
        navigate("/agency");
      }
    } catch (err: any) {
      setError(err.response?.data?.error || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Inject CSS keyframes for the animated tactical pattern */}
      <style>
        {`
          @keyframes strip-drift {
            0% { background-position: 0% 0%; }
            100% { background-position: 100% 100%; }
          }

          @keyframes strip-pulse {
            0%, 100% { opacity: 0.25; }
            50% { opacity: 0.6; }
          }

          .tactical-pattern {
            background-image: repeating-linear-gradient(
              45deg,
              rgba(109,40,217,0.2) 0px,
              rgba(109,40,217,0.2) 1px,
              transparent 1px,
              transparent 40px
            );
            animation: strip-drift 12s linear infinite,
                       strip-pulse 4s ease-in-out infinite;
          }
        `}
      </style>

      <div className="min-h-screen flex flex-col bg-gradient-to-br from-slate-50 to-sky-50">
        {/* Header */}
        <header className="h-20 w-full flex items-center justify-between px-6 lg:px-10 border-b border-white/20 backdrop-blur-md bg-white/40 shadow-sm">
          <img
            src={logo}
            alt="Yantra Drishti Logo"
            className="h-12 md:h-14 object-contain"
          />

          {/* Title – Orbitron font + dark violet gradient */}
          <h1
            className="text-4xl md:text-5xl font-bold tracking-tight"
            style={{ fontFamily: "'Orbitron', sans-serif" }}
          >
            <span className="bg-gradient-to-r from-violet-800 via-violet-700 to-indigo-700 bg-clip-text text-transparent">
              Yantra Drishti
            </span>
          </h1>

          <img
            src={CQAE_NAVY_logo}
            alt="CQAE Navy Logo"
            className="h-14 md:h-16 object-contain"
          />
        </header>

        {/* Main content */}
        <main className="flex-1 flex flex-col lg:flex-row">
          {/* Left Image Panel */}
          <div className="hidden lg:flex lg:w-1/2 relative">
            <img
              src={banner}
              alt="Banner"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
            <div className="relative z-10 flex items-end p-12">
              <p className="text-white/80 text-lg font-light max-w-md">
                
              </p>
            </div>
          </div>

          {/* Right Form Panel with tactical pattern */}
          <div className="flex w-full lg:w-1/2 items-center justify-center px-6 py-12 relative">
            {/* Tactical light‑strip pattern – now animated */}
            <div className="absolute inset-0 z-0 pointer-events-none tactical-pattern" />

            <div className="w-full max-w-md relative z-10">
              {/* Card */}
              <div className="bg-white/90 backdrop-blur-sm rounded-2xl shadow-2xl p-8 md:p-10 border border-violet-200/50">
                <div className="text-center mb-8">
                  <h2 className="text-2xl font-semibold text-gray-900">
                    Welcome back
                  </h2>
                  <p className="text-sm text-gray-500 mt-1">
                    Sign in to your account to continue
                  </p>
                </div>

                <form onSubmit={handleLogin} className="space-y-5">
                  {/* Email */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      Email address
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="you@example.com"
                      className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-violet-700 focus:border-transparent transition-colors outline-none"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>

                  {/* Password */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPass ? "text" : "password"}
                        required
                        placeholder="••••••••"
                        className="w-full px-4 py-3 pr-12 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-violet-700 focus:border-transparent transition-colors outline-none"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass(!showPass)}
                        className="absolute right-3 top-3 text-gray-400 hover:text-gray-600"
                      >
                        {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>

                  {/* Error */}
                  {error && (
                    <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
                      {error}
                    </div>
                  )}

                  {/* Submit button – dark violet */}
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 bg-violet-700 hover:bg-violet-800 text-white text-sm font-medium rounded-xl transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
                  >
                    {loading ? "Signing in..." : "Sign in"}
                    {!loading && <ArrowRight size={18} />}
                  </button>
                </form>
              </div>

              <p className="text-center text-xs text-violet-400/80 mt-6">
                © 2026 BEL Yantra Drishti. All rights reserved.
              </p>
            </div>
          </div>
        </main>
      </div>
    </>
  );
};