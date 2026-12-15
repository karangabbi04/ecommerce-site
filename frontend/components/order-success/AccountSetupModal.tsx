"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Eye, EyeOff, User, Mail, Lock, CheckCircle2, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import type { Route } from "next";

import { useRegisterUserAfterOrder } from "@/hooks/mutations/use-signup";
import { useAuthStore } from "@/store/auth.store";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface AccountSetupModalProps {
  open: boolean;
  onClose: () => void;
  email: string;
  customerName?: string;
}

export default function AccountSetupModal({
  open,
  onClose,
  email,
  customerName,
}: AccountSetupModalProps) {
  const [password, setPassword]           = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword]   = useState(false);
  const [showConfirm, setShowConfirm]     = useState(false);
  const [errors, setErrors]               = useState<{ password?: string; confirm?: string }>({});
  const router = useRouter();
  const setUser = useAuthStore((state) => state.setUser);
  const registerUser = useRegisterUserAfterOrder();
  const isLoading = registerUser.isPending;
  const submitted = registerUser.isSuccess;
  const requestError =
    registerUser.error instanceof Error ? registerUser.error.message : null;
  const accountAlreadyExists = /user already exists|already exists/i.test(requestError ?? "");

  /* ── Validation ───────────────────────────────────────────────────────── */
  const validate = () => {
    const newErrors: typeof errors = {};
    if (password.length < 8)
      newErrors.password = "Password must be at least 8 characters.";
    if (!/[A-Z]/.test(password))
      newErrors.password = "Must contain at least one uppercase letter.";
    if (!/[0-9]/.test(password))
      newErrors.password = "Must contain at least one number.";
    if (password !== confirmPassword)
      newErrors.confirm = "Passwords do not match.";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  /* ── Password strength bar ────────────────────────────────────────────── */
  const getStrength = (): { label: string; color: string; width: string } => {
    let score = 0;
    if (password.length >= 8)       score++;
    if (/[A-Z]/.test(password))     score++;
    if (/[0-9]/.test(password))     score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;

    if (score <= 1) return { label: "Weak",   color: "bg-red-400",    width: "w-1/4" };
    if (score === 2) return { label: "Fair",   color: "bg-yellow-400", width: "w-2/4" };
    if (score === 3) return { label: "Good",   color: "bg-blue-400",   width: "w-3/4" };
    return              { label: "Strong", color: "bg-green-500",  width: "w-full" };
  };

  const strength = password.length > 0 ? getStrength() : null;

  /* ── Submit ───────────────────────────────────────────────────────────── */
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    registerUser.mutate({
      name: customerName?.trim() || "Customer",
      email,
      password,
    }, {
      onSuccess: ({ user }) => {
        setUser({
          id: user.id,
          name: user.name ?? "Customer",
          email: user.email,
          role: user.role,
        });
        router.push("/account" as Route);
      },
    });
  };

  /* ── Reset on close ───────────────────────────────────────────────────── */
  const handleClose = () => {
    registerUser.reset();
    setPassword("");
    setConfirmPassword("");
    setErrors({});
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md p-0 overflow-hidden border-0 shadow-2xl">
        {/* ── Gradient header strip ─────────────────────────────────────────── */}
        <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 px-6 pt-6 pb-10 relative">
          {/* Close button */}
          <button
            onClick={handleClose}
            className="absolute top-4 right-4 text-white/70 hover:text-white transition-colors"
          >
            {/* <X className="h-5 w-5" /> */}
          </button>

          {/* Avatar circle */}
          <motion.div
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 15 }}
            className="flex items-center justify-center mb-4"
          >
            <div className="bg-white/20 backdrop-blur-sm rounded-full p-4 ring-4 ring-white/30">
              <User className="h-8 w-8 text-white" />
            </div>
          </motion.div>

          <DialogHeader className="text-center">
            <DialogTitle className="text-xl font-bold text-white">
              {submitted ? "Account Ready! 🎉" : "Create Your Account"}
            </DialogTitle>
            <DialogDescription className="text-blue-100 mt-1">
              {submitted
                ? "Your account has been set up successfully."
                : "Save your order & track future purchases easily."}
            </DialogDescription>
          </DialogHeader>
        </div>

        {/* ── Card body — slightly overlaps gradient ─────────────────────── */}
        <div className="bg-white rounded-t-3xl -mt-6 px-6 pb-6 pt-6">
          <AnimatePresence mode="wait">

            {/* ── Success state ──────────────────────────────────────────── */}
            {submitted ? (
              <motion.div
                key="success"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center gap-4 py-4 text-center"
              >
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 200, delay: 0.1 }}
                  className="rounded-full bg-green-100 p-4"
                >
                  <CheckCircle2 className="h-10 w-10 text-green-500" />
                </motion.div>
                <div>
                  <p className="font-semibold text-gray-800 text-lg">Welcome, {customerName ?? "there"}!</p>
                  <p className="text-sm text-gray-500 mt-1">
                    You can now log in with <span className="font-medium text-indigo-600">{email}</span>
                  </p>
                </div>
                <Button
                  onClick={handleClose}
                  className="mt-2 w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700"
                >
                  Continue Shopping
                </Button>
              </motion.div>
            ) : (

              /* ── Form state ──────────────────────────────────────────── */
              <motion.form
                key="form"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                onSubmit={handleSubmit}
                className="space-y-4"
              >

                {/* Email — read-only, pre-filled from order */}
                <div className="space-y-1.5">
                  <Label className="text-sm font-medium text-gray-700">Email Address</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      value={email}
                      readOnly
                      className="pl-9 bg-gray-50 text-gray-600 cursor-not-allowed border-gray-200 focus-visible:ring-0"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-indigo-500 font-medium">
                      Auto-filled
                    </span>
                  </div>
                  <p className="text-xs text-gray-400">
                    This is the email from your order address.
                  </p>
                </div>

                {/* Password */}
                <div className="space-y-1.5">
                  <Label className="text-sm font-medium text-gray-700">
                    Create Password
                  </Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      type={showPassword ? "text" : "password"}
                      placeholder="Min. 8 characters"
                      value={password}
                      disabled={isLoading}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setErrors((prev) => ({ ...prev, password: undefined }));
                        if (!isLoading) registerUser.reset();
                      }}
                      className={`pl-9 pr-10 ${errors.password ? "border-red-400 focus-visible:ring-red-300" : ""}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {/* Strength bar */}
                  {strength && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      className="space-y-1"
                    >
                      <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
                        <motion.div
                          className={`h-full rounded-full ${strength.color}`}
                          initial={{ width: 0 }}
                          animate={{ width: strength.width }}
                          transition={{ duration: 0.3 }}
                        />
                      </div>
                      <p className={`text-xs font-medium ${
                        strength.label === "Strong" ? "text-green-600"
                        : strength.label === "Good"  ? "text-blue-500"
                        : strength.label === "Fair"  ? "text-yellow-500"
                        : "text-red-400"
                      }`}>
                        {strength.label} password
                      </p>
                    </motion.div>
                  )}

                  {errors.password && (
                    <p className="text-xs text-red-500">{errors.password}</p>
                  )}
                </div>

                {/* Confirm Password */}
                <div className="space-y-1.5">
                  <Label className="text-sm font-medium text-gray-700">
                    Confirm Password
                  </Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                      type={showConfirm ? "text" : "password"}
                      placeholder="Re-enter your password"
                      value={confirmPassword}
                      disabled={isLoading}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        setErrors((prev) => ({ ...prev, confirm: undefined }));
                        if (!isLoading) registerUser.reset();
                      }}
                      className={`pl-9 pr-10 ${errors.confirm ? "border-red-400 focus-visible:ring-red-300" : ""}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {/* Match indicator */}
                  {confirmPassword.length > 0 && (
                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className={`text-xs font-medium ${
                        password === confirmPassword ? "text-green-600" : "text-red-400"
                      }`}
                    >
                      {password === confirmPassword ? "✓ Passwords match" : "✗ Passwords do not match"}
                    </motion.p>
                  )}

                  {errors.confirm && (
                    <p className="text-xs text-red-500">{errors.confirm}</p>
                  )}
                </div>

                {accountAlreadyExists ? (
                  <div
                    role="alert"
                    className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
                  >
                    <p>
                      An account already exists for this email. Please sign in with your existing password to access your account.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full border-amber-300 bg-white"
                      onClick={() => {
                        handleClose();
                        router.push(
                          `/auth/login?email=${encodeURIComponent(email)}` as Route,
                        );
                      }}
                    >
                      Go to login
                    </Button>
                  </div>
                ) : requestError && (
                  <p role="alert" className="text-sm text-red-500">
                    {requestError}
                  </p>
                )}

                {/* Submit */}
                <Button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 shadow-lg shadow-blue-200 mt-2"
                >
                  {isLoading ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creating account…
                    </span>
                  ) : (
                    "Create Account"
                  )}
                </Button>

                <p className="text-center text-xs text-gray-400 pb-1">
                  Already have an account?{" "}
                  <button
                    type="button"
                    onClick={handleClose}
                    className="text-indigo-600 hover:underline font-medium"
                  >
                    Sign in
                  </button>
                </p>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </DialogContent>
    </Dialog>
  );
}
