import type { AuthError } from "@supabase/supabase-js";

export function authErrorMessage(error: AuthError) {
  switch (error.code) {
    case "invalid_credentials":
      return "auth.invalid";
    case "user_already_exists":
    case "email_exists":
      return "auth.exists";
    case "weak_password":
      return "auth.weak";
    default:
      return "auth.generic";
  }
}
