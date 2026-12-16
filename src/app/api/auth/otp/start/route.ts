import { body, handle } from "@/server/http";
import { startOtp } from "@/server/auth";
import { rateLimit } from "@/server/community";
export const POST = handle(async (req) => {
  rateLimit(`otp:${req.headers.get("x-forwarded-for") ?? "local"}`, 8, 60 * 60_000);
  const { phone } = await body<{ phone: string }>(req);
  rateLimit(`otp-phone:${(phone ?? "").replace(/\D/g, "").slice(-10)}`, 5, 60 * 60_000);
  return startOtp(phone);
});
