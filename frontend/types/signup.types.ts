// components/auth/types.ts

import { tuple } from "zod";

export type SignupFormData = {
  name: string;
  email: string;
  password: string;
};

export type SignupRequest = SignupFormData;

export type SignupResponse = {
  success: boolean;
  message: string;
};

export type VerifyOtpRequest = {
  email: string;
  otp: string;
};

export type VerifyOtpResponse = {
  success: boolean;
  message: string;
};

export type ApiError = {
  message: string;
};

export type LoginRequest = {

  email:string;
  password:string;
};

export type RegisterAfterOrderRequest = {
  name: string;
  email: string;
  password: string;
};

export type RegisterAfterOrderResponse = {
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    role: "USER" | "ADMIN";
    emailVerified: boolean;
    createdAt: string;
    updatedAt: string;
  };
  accessToken: string;
  refreshToken: string;
};