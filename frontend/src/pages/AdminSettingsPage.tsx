import React, { useCallback, useEffect, useState } from 'react';
import {
  UserCog, KeyRound, Mail, Phone, ShieldCheck, Save, Eye, EyeOff,
  CheckCircle2, AlertCircle, ChevronDown, ChevronUp, MessageSquare, RotateCcw
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useUnsavedGuard } from '../context/UnsavedGuardContext';

interface AdminSettingsData {
  loginId: string;
  name: string;
  email: string;
  secondaryEmail?: string;
  role: string;
  otpEnabled: boolean;
  whatsappNumber: string;
  whatsappProvider: 'meta_cloud_api' | 'webhook';
  whatsappPhoneNumberId: string;
  whatsappTemplateName: string;
  whatsappWebhookUrl: string;
  hasWhatsappApiToken: boolean;
  maskedWhatsappApiToken: string;
  whatsappApiConfigured: boolean;
  passwordUpdatedAt: string | null;
  lastLoginAt: string | null;
  settingsUpdatedAt: string | null;
}

export function AdminSettingsPage() {
  const { refreshAuth } = useAuth();
  const { setGuard } = useUnsavedGuard();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedData, setSavedData] = useState<AdminSettingsData | null>(null);

  // Editable core fields
  const [loginId, setLoginId] = useState('');
  const [email, setEmail] = useState('');
  const [secondaryEmail, setSecondaryEmail] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [otpEnabled, setOtpEnabled] = useState(false);

  // Password change fields (optional unless updating password)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  // Future WhatsApp Business API integration fields
  const [showApiConfig, setShowApiConfig] = useState(false);
  const [whatsappProvider, setWhatsappProvider] = useState<'meta_cloud_api' | 'webhook'>('meta_cloud_api');
  const [whatsappPhoneNumberId, setWhatsappPhoneNumberId] = useState('');
  const [whatsappTemplateName, setWhatsappTemplateName] = useState('admin_login_otp');
  const [whatsappWebhookUrl, setWhatsappWebhookUrl] = useState('');
  const [whatsappApiToken, setWhatsappApiToken] = useState('');

  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const applyServerSettings = useCallback((s: AdminSettingsData) => {
    setSavedData(s);
    setLoginId(s.loginId || '');
    setEmail(s.email || '');
    setSecondaryEmail(s.secondaryEmail || '');
    setWhatsappNumber(s.whatsappNumber || '+91 6355925557');
    setOtpEnabled(Boolean(s.otpEnabled));
    setWhatsappProvider(s.whatsappProvider === 'webhook' ? 'webhook' : 'meta_cloud_api');
    setWhatsappPhoneNumberId(s.whatsappPhoneNumberId || '');
    setWhatsappTemplateName(s.whatsappTemplateName || 'admin_login_otp');
    setWhatsappWebhookUrl(s.whatsappWebhookUrl || '');
    setWhatsappApiToken('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  }, []);

  const loadAdminSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ settings: AdminSettingsData }>('/api/admin-settings', {
        cache: 'no-store',
      });
      applyServerSettings(res.settings);
    } catch (err: any) {
      setBanner({ type: 'err', text: err?.message || 'Failed to load Admin Settings.' });
    } finally {
      setLoading(false);
    }
  }, [applyServerSettings]);

  useEffect(() => {
    loadAdminSettings();
  }, [loadAdminSettings]);

  const isDirty = Boolean(
    savedData &&
      (loginId !== savedData.loginId ||
        email !== savedData.email ||
        secondaryEmail !== (savedData.secondaryEmail || '') ||
        whatsappNumber !== savedData.whatsappNumber ||
        otpEnabled !== Boolean(savedData.otpEnabled) ||
        whatsappProvider !== savedData.whatsappProvider ||
        whatsappPhoneNumberId !== savedData.whatsappPhoneNumberId ||
        whatsappTemplateName !== savedData.whatsappTemplateName ||
        whatsappWebhookUrl !== savedData.whatsappWebhookUrl ||
        whatsappApiToken.length > 0 ||
        newPassword.length > 0 ||
        confirmPassword.length > 0)
  );

  const saveAllSettings = useCallback(async (): Promise<boolean> => {
    setBanner(null);

    const cleanLoginId = loginId.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanSecondaryEmail = secondaryEmail.trim().toLowerCase();
    const cleanWhatsapp = whatsappNumber.trim();
    const wantsPasswordUpdate = newPassword.length > 0 || confirmPassword.length > 0;

    if (cleanLoginId.length < 3) {
      setBanner({ type: 'err', text: 'Login ID must be at least 3 characters long.' });
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setBanner({ type: 'err', text: 'Please enter a valid Email Address.' });
      return false;
    }
    if (cleanSecondaryEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanSecondaryEmail)) {
      setBanner({ type: 'err', text: 'Please enter a valid Secondary Admin Email Address (or leave blank).' });
      return false;
    }
    if (cleanSecondaryEmail && cleanSecondaryEmail === cleanEmail) {
      setBanner({ type: 'err', text: 'Secondary Admin Email must be different from the primary Email Address.' });
      return false;
    }
    const digits = cleanWhatsapp.replace(/\D/g, '');
    if (!cleanWhatsapp || digits.length < 7 || digits.length > 16) {
      setBanner({ type: 'err', text: 'Please enter a valid WhatsApp Number including country code (e.g. +91 6355925557).' });
      return false;
    }
    if (wantsPasswordUpdate) {
      if (!currentPassword) {
        setBanner({ type: 'err', text: 'Please enter your Current Password to update your password.' });
        return false;
      }
      if (!newPassword) {
        setBanner({ type: 'err', text: 'Please enter a New Password.' });
        return false;
      }
      if (newPassword !== confirmPassword) {
        setBanner({ type: 'err', text: 'New Password and Confirm Password do not match.' });
        return false;
      }
    }

    setSaving(true);
    try {
      const payload: Record<string, any> = {
        loginId: cleanLoginId,
        email: cleanEmail,
        secondaryEmail: cleanSecondaryEmail,
        whatsappNumber: cleanWhatsapp,
        otpEnabled: Boolean(otpEnabled),
        whatsappProvider,
        whatsappPhoneNumberId: whatsappPhoneNumberId.trim(),
        whatsappTemplateName: whatsappTemplateName.trim() || 'admin_login_otp',
        whatsappWebhookUrl: whatsappWebhookUrl.trim(),
      };
      if (whatsappApiToken.trim()) {
        payload.whatsappApiToken = whatsappApiToken.trim();
      }
      if (wantsPasswordUpdate && newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
        payload.confirmPassword = confirmPassword;
      }

      const res = await apiRequest<{ message: string; settings: AdminSettingsData }>('/api/admin-settings', {
        method: 'PUT',
        cache: 'no-store',
        json: payload,
      });

      applyServerSettings(res.settings);
      await refreshAuth();
      setBanner({ type: 'ok', text: res.message || 'Admin settings saved successfully.' });
      return true;
    } catch (err: any) {
      setBanner({ type: 'err', text: err?.message || 'Failed to save Admin Settings.' });
      return false;
    } finally {
      setSaving(false);
    }
  }, [
    applyServerSettings,
    confirmPassword,
    currentPassword,
    email,
    secondaryEmail,
    loginId,
    newPassword,
    otpEnabled,
    refreshAuth,
    whatsappApiToken,
    whatsappNumber,
    whatsappPhoneNumberId,
    whatsappProvider,
    whatsappTemplateName,
    whatsappWebhookUrl,
  ]);

  useEffect(() => {
    setGuard(
      isDirty
        ? {
            isDirty: true,
            onSave: saveAllSettings,
            onDiscard: () => {
              if (savedData) applyServerSettings(savedData);
              setBanner(null);
            },
          }
        : null
    );
    return () => setGuard(null);
  }, [applyServerSettings, isDirty, saveAllSettings, savedData, setGuard]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveAllSettings();
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Loading Admin Settings...
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#123D64] flex items-center gap-2">
            <UserCog className="h-5 w-5 text-[#078BC7]" />
            Admin Settings
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage your admin Login ID, password, registered email address, WhatsApp number, and OTP verification.
          </p>
        </div>

        {isDirty && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-800">
            Unsaved changes
          </span>
        )}
      </div>

      {banner && (
        <div
          className={`flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs font-medium ${
            banner.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {banner.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* 1. Login ID & Password */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-[#078BC7]">
                <KeyRound className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#123D64]">1. Login ID &amp; Password</h2>
                <p className="text-[11px] text-slate-500">
                  Used to sign in to your Admin Dashboard. Passwords are stored securely with scrypt hashing.
                </p>
              </div>
            </div>
            {savedData?.passwordUpdatedAt && (
              <span className="text-[11px] text-slate-400">
                Updated {new Date(savedData.passwordUpdatedAt).toLocaleDateString()}
              </span>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Admin Login ID <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={80}
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                placeholder="e.g. Vedanta International"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#078BC7] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                You can sign in using either this Login ID or your registered Email Address.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password Status
              </label>
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                <span className="font-mono tracking-wider text-slate-700">••••••••••••</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                  <ShieldCheck className="h-3 w-3" /> Scrypt Protected
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Leave the password fields below blank to keep your current password unchanged.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-700">Change Password (Optional)</div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Current Password</label>
                <div className="relative">
                  <input
                    type={showCurrentPw ? 'text' : 'password'}
                    name="admin_opt_cur_pw"
                    autoComplete="new-password"
                    data-lpignore="true"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 pr-9 text-xs text-slate-900 focus:border-[#078BC7] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                  >
                    {showCurrentPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">New Password</label>
                <div className="relative">
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    name="admin_opt_new_pw"
                    autoComplete="new-password"
                    data-lpignore="true"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 10 chars, strong"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 pr-9 text-xs text-slate-900 focus:border-[#078BC7] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                  >
                    {showNewPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Confirm New Password</label>
                <div className="relative">
                  <input
                    type={showConfirmPw ? 'text' : 'password'}
                    name="admin_opt_cfm_pw"
                    autoComplete="new-password"
                    data-lpignore="true"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 pr-9 text-xs text-slate-900 focus:border-[#078BC7] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label={showConfirmPw ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirmPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              Password requirement: at least 10 characters with uppercase, lowercase, a number, and a special character.
            </p>
          </div>
        </section>

        {/* 2. Email Address & 3. WhatsApp Number */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-[#123D64]">2. Contact &amp; Registered Account Details</h2>
            <p className="text-[11px] text-slate-500">
              Update your registered admin email address and WhatsApp number used for OTP verification and notifications.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-[#078BC7]" />
                Registered Admin Email Address <span className="text-red-500">*</span>
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@vedantainternational.com"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#078BC7] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Primary email associated with your admin profile and security logs.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-[#078BC7]" />
                Secondary Admin Email (Alternate Login)
              </label>
              <input
                type="email"
                value={secondaryEmail}
                onChange={(e) => setSecondaryEmail(e.target.value)}
                placeholder="kananikrushn16@gmail.com"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#078BC7] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Optional alternate email allowed to sign in to this same admin account.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-[#078BC7]" />
                WhatsApp Number (OTP &amp; Notifications) <span className="text-red-500">*</span>
              </label>
              <input
                type="tel"
                required
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="+91 6355925557"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#078BC7] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Include country code (e.g. +91 6355925557). Synced with inquiry WhatsApp notifications.
              </p>
            </div>
          </div>
        </section>

        {/* 3. OTP Verification */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#078BC7] mt-0.5">
                <MessageSquare className="h-4 w-4" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-[#123D64]">3. OTP Verification (WhatsApp)</h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                      otpEnabled
                        ? savedData?.whatsappApiConfigured
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-sky-100 text-sky-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {otpEnabled
                      ? savedData?.whatsappApiConfigured
                        ? 'ON • WhatsApp API Active'
                        : 'ON • Ready for WhatsApp API'
                      : 'OFF (Default)'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {otpEnabled
                    ? 'OTP verification is enabled. Once WhatsApp API credentials are configured, login will verify via WhatsApp OTP.'
                    : 'OTP verification is currently OFF. Signing in only requires your Login ID/Email and Password.'}
                </p>
              </div>
            </div>

            {/* Clean ON / OFF Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={otpEnabled}
              aria-label="Toggle OTP Verification"
              onClick={() => setOtpEnabled((prev) => !prev)}
              className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold transition border ${
                otpEnabled
                  ? 'bg-[#078BC7] border-[#078BC7] text-white'
                  : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full transition ${
                  otpEnabled ? 'bg-white' : 'bg-slate-400'
                }`}
              />
              <span>{otpEnabled ? 'OTP: ON' : 'OTP: OFF'}</span>
            </button>
          </div>

          {otpEnabled && !savedData?.whatsappApiConfigured && (
            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-900">
              <strong>Future WhatsApp API Ready:</strong> OTP enforcement during login activates only after WhatsApp Business API credentials are saved below, preventing accidental lockouts while API setup is pending.
            </div>
          )}

          {/* Expandable WhatsApp Business API Configuration for future integration */}
          <div className="border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setShowApiConfig((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#078BC7] hover:underline"
            >
              {showApiConfig ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              WhatsApp Business API Integration Settings (Optional / Future Use)
            </button>

            {showApiConfig && (
              <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 text-xs">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Integration Mode</label>
                    <select
                      value={whatsappProvider}
                      onChange={(e) => setWhatsappProvider(e.target.value === 'webhook' ? 'webhook' : 'meta_cloud_api')}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800"
                    >
                      <option value="meta_cloud_api">Meta WhatsApp Business Cloud API</option>
                      <option value="webhook">Custom WhatsApp OTP Webhook</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      API Access Token {savedData?.hasWhatsappApiToken ? `(Saved: ${savedData.maskedWhatsappApiToken})` : ''}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        autoComplete="off"
                        value={whatsappApiToken}
                        onChange={(e) => setWhatsappApiToken(e.target.value)}
                        placeholder={savedData?.hasWhatsappApiToken ? 'Leave blank to keep saved token' : 'Paste API token when ready'}
                        className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800"
                      />
                      {savedData?.hasWhatsappApiToken && (
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await apiRequest<{ settings: AdminSettingsData }>('/api/admin-settings/clear-whatsapp-token', {
                              method: 'POST',
                            });
                            applyServerSettings(r.settings);
                            setBanner({ type: 'ok', text: 'Cleared stored WhatsApp API token.' });
                          }}
                          className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {whatsappProvider === 'meta_cloud_api' ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Phone Number ID</label>
                      <input
                        type="text"
                        value={whatsappPhoneNumberId}
                        onChange={(e) => setWhatsappPhoneNumberId(e.target.value)}
                        placeholder="e.g. 123456789012345"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">OTP Template Name</label>
                      <input
                        type="text"
                        value={whatsappTemplateName}
                        onChange={(e) => setWhatsappTemplateName(e.target.value)}
                        placeholder="admin_login_otp"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">OTP Delivery Webhook URL</label>
                    <input
                      type="url"
                      value={whatsappWebhookUrl}
                      onChange={(e) => setWhatsappWebhookUrl(e.target.value)}
                      placeholder="https://your-whatsapp-gateway.example.com/send-otp"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* 4. Save Changes Footer */}
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs space-y-3">
          {banner && (
            <div
              className={`flex items-start gap-2 rounded-xl border p-3 text-xs font-medium ${
                banner.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {banner.type === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
              )}
              <span>{banner.text}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              All settings are stored securely inside the Admin Dashboard database and remain editable anytime.
            </p>

            <div className="flex items-center gap-2.5">
              {isDirty && savedData && (
                <button
                  type="button"
                  onClick={() => {
                    applyServerSettings(savedData);
                    setBanner(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-[#123D64] px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#0B3765] disabled:opacity-60 transition"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Saving Changes...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
