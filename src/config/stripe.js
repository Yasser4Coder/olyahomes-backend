import Stripe from "stripe";
import { env } from "./env.js";
import { AppError } from "../utils/AppError.js";

/** @type {Stripe | null} */
let stripeClient = null;

export function getStripe() {
  if (!env.stripeSecretKey) {
    throw new AppError("Stripe is not configured.", 503, "STRIPE_NOT_CONFIGURED");
  }
  if (!stripeClient) {
    stripeClient = new Stripe(env.stripeSecretKey);
  }
  return stripeClient;
}

export function isStripeConfigured() {
  return Boolean(env.stripeSecretKey);
}
