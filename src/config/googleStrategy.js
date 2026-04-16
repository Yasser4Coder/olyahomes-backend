import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { env } from "./env.js";
import { upsertGoogleUser } from "../services/auth.service.js";

let registered = false;

/**
 * Registers Google OAuth when env is complete. Stateless (no express-session).
 * @returns {boolean} whether Google routes should be mounted
 */
export function configureGoogleStrategy() {
  if (!env.googleClientId || !env.googleClientSecret || !env.googleCallbackUrl) {
    return false;
  }

  if (registered) {
    return true;
  }
  registered = true;

  if (
    env.googleCallbackUrl.includes("localhost:3000") ||
    env.googleCallbackUrl.includes("127.0.0.1:3000")
  ) {
    console.warn(
      "[auth] GOOGLE_CALLBACK_URL points at port 3000 (Next.js). Google must redirect to the API " +
        "(e.g. http://localhost:4000/api/v1/auth/google/callback). Update .env and Google Cloud redirect URIs.",
    );
  }

  passport.use(
    new GoogleStrategy(
      {
        clientID: env.googleClientId,
        clientSecret: env.googleClientSecret,
        callbackURL: env.googleCallbackUrl,
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const user = await upsertGoogleUser(profile);
          done(null, user);
        } catch (err) {
          done(err);
        }
      },
    ),
  );

  return true;
}
