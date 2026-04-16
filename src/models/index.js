import { sequelize } from "../config/database.js";
import { initUser } from "./user.model.js";
import { initProperty } from "./property.model.js";
import { initPropertyImage } from "./propertyImage.model.js";
import { initBooking } from "./booking.model.js";
import { initPayment } from "./payment.model.js";
import { initContactMessage } from "./contactMessage.model.js";
import { initRefreshToken } from "./refreshToken.model.js";
import { initFavorite } from "./favorite.model.js";
import { initRefund } from "./refund.model.js";
import { initTestimonial } from "./testimonial.model.js";

const User = initUser(sequelize);
const Property = initProperty(sequelize);
const PropertyImage = initPropertyImage(sequelize);
const Booking = initBooking(sequelize);
const Payment = initPayment(sequelize);
const ContactMessage = initContactMessage(sequelize);
const RefreshToken = initRefreshToken(sequelize);
const Favorite = initFavorite(sequelize);
const Refund = initRefund(sequelize);
const Testimonial = initTestimonial(sequelize);

// —— User (owner) ↔ Property ——
User.hasMany(Property, { foreignKey: "ownerId", as: "ownedProperties" });
Property.belongsTo(User, { foreignKey: "ownerId", as: "owner" });

// —— Property ↔ gallery ——
Property.hasMany(PropertyImage, {
  foreignKey: "propertyId",
  as: "images",
  onDelete: "CASCADE",
});
PropertyImage.belongsTo(Property, { foreignKey: "propertyId", as: "property" });

// —— Guest ↔ Booking ↔ Property ——
User.hasMany(Booking, { foreignKey: "guestId", as: "guestBookings" });
Booking.belongsTo(User, { foreignKey: "guestId", as: "guest" });

Property.hasMany(Booking, { foreignKey: "propertyId", as: "bookings" });
Booking.belongsTo(Property, { foreignKey: "propertyId", as: "property" });

Favorite.belongsTo(User, { foreignKey: "userId", as: "user" });
Favorite.belongsTo(Property, { foreignKey: "propertyId", as: "property" });
User.hasMany(Favorite, { foreignKey: "userId", as: "favorites" });
Property.hasMany(Favorite, { foreignKey: "propertyId", as: "favorites" });

// —— Booking ↔ Payment ——
Booking.hasMany(Payment, { foreignKey: "bookingId", as: "payments" });
Payment.belongsTo(Booking, { foreignKey: "bookingId", as: "booking" });

Booking.hasOne(Refund, { foreignKey: "bookingId", as: "refund" });
Refund.belongsTo(Booking, { foreignKey: "bookingId", as: "booking" });
Refund.belongsTo(User, { foreignKey: "guestUserId", as: "guest" });

// —— Refresh tokens ——
User.hasMany(RefreshToken, { foreignKey: "userId", as: "refreshTokens" });
RefreshToken.belongsTo(User, { foreignKey: "userId", as: "user" });

export {
  sequelize,
  User,
  Property,
  PropertyImage,
  Booking,
  Payment,
  ContactMessage,
  RefreshToken,
  Favorite,
  Refund,
  Testimonial,
};
