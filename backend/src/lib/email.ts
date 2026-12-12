
import { OtpPurpose } from "@prisma/client";
import { Resend } from "resend";

type SendSignupOTPEmailParams = {
  to: string;
  otp: string;
  purpose?:OtpPurpose;
};

export async function sendOTPEmail({
  to,
  otp,
}: SendSignupOTPEmailParams) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FORM?.trim();

  if (!apiKey) {
    throw new Error("RESEND_API_KEY is missing or empty.");
  }
  if (!from) {
    throw new Error("EMAIL_FORM is missing or empty.");
  }

  const resend = new Resend(apiKey);
  const { data, error } = await resend.emails.send({
    from,
    to,
    subject: "Verify your email",
    html: `
      <div style="font-family: Arial, sans-serif;">
        <h2>Email Verification</h2>
        <p>Your signup OTP is:</p>
        <h1 style="letter-spacing: 4px;">${otp}</h1>
        <p>This OTP will expire in 10 minutes.</p>
        <p>If you did not request this, you can ignore this email.</p>
      </div>
    `,
  });
  if (error) {
    throw new Error(`Resend rejected the OTP email (${error.name}): ${error.message}`);
  }
  if (!data) {
    throw new Error("Resend did not return a confirmation for the OTP email.");
  }

  console.log("OTP email accepted by Resend:", data.id);

  return data;
}
