import React, { useState } from 'react';
import { Lock, Mail, ShieldCheck, AlertCircle, MessageSquare, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { login, verifyOtp } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Active only when OTP Verification is enabled AND WhatsApp Business API is connected
  const [otpChallenge, setOtpChallenge] = useState<{
    challengeId: string;
    maskedWhatsapp: string;
  } | null>(null);
  const [otpCode, setOtpCode] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result = await login(email, password);
      if (result.requiresOtp && result.challengeId) {
        setOtpChallenge({
          challengeId: result.challengeId,
          maskedWhatsapp: result.maskedWhatsapp || 'your WhatsApp number',
        });
        setOtpCode('');
      }
    } catch (err: any) {
      setError(err.message || 'Sign in failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpChallenge) return;
    setError('');
    setSubmitting(true);
    try {
      await verifyOtp(otpChallenge.challengeId, otpCode.trim());
    } catch (err: any) {
      setError(err.message || 'OTP verification failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 via-sky-50/40 to-slate-100 p-4">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#123D64] text-white font-bold text-xl border border-sky-400">
            V
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#123D64]">VEDANTA INTERNATIONAL</h1>
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-600">Secure Admin Portal</p>
          </div>
        </div>

        <h2 className="text-xl font-bold text-slate-900">
          {otpChallenge ? 'Verify WhatsApp OTP' : 'Sign in to Admin Panel'}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          {otpChallenge
            ? `Enter the 6-digit verification code sent to ${otpChallenge.maskedWhatsapp}.`
            : 'Enter your administrator credentials to manage website content, products, blogs, and SEO.'}
        </p>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {!otpChallenge ? (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Admin ID or Email</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Vedanta International or admin@vedantainternational.com"
                  className="w-full rounded-xl border border-slate-200 pl-10 pr-3.5 py-2.5 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-slate-200 pl-10 pr-3.5 py-2.5 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-sky-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-sky-700 disabled:opacity-50 transition"
            >
              {submitting ? 'Signing in...' : 'Sign In Securely'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">6-Digit WhatsApp OTP</label>
              <div className="relative">
                <MessageSquare className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code"
                  className="w-full rounded-xl border border-slate-200 pl-10 pr-3.5 py-2.5 text-sm tracking-widest font-semibold focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-sky-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-sky-700 disabled:opacity-50 transition"
            >
              {submitting ? 'Verifying OTP...' : 'Verify & Sign In'}
            </button>

            <button
              type="button"
              onClick={() => {
                setOtpChallenge(null);
                setOtpCode('');
                setError('');
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Password Sign In
            </button>
          </form>
        )}

        <div className="mt-6 flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
          <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>Protected by scrypt password hashing, HTTP-only sessions, CSRF tokens, and login rate limiting.</span>
        </div>
      </div>
    </div>
  );
}
