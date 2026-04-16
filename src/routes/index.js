import { Router } from "express";
import authRoutes from "./auth.routes.js";
import bookingsRoutes from "./bookings.routes.js";
import dashboardRoutes from "./dashboard.routes.js";
import favoritesRoutes from "./favorites.routes.js";
import healthRoutes from "./health.routes.js";
import contactRoutes from "./contact.routes.js";
import paymentsRoutes from "./payments.routes.js";
import propertiesRoutes from "./properties.routes.js";
import testimonialsRoutes from "./testimonials.routes.js";

const v1 = Router();

v1.use(healthRoutes);
v1.use("/auth", authRoutes);
v1.use("/bookings", bookingsRoutes);
v1.use("/payments", paymentsRoutes);
v1.use("/contact", contactRoutes);
v1.use("/properties", propertiesRoutes);
v1.use("/favorites", favoritesRoutes);
v1.use("/testimonials", testimonialsRoutes);
v1.use("/dashboard", dashboardRoutes);

const api = Router();
api.use("/v1", v1);

export default api;
