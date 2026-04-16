import { Op } from "sequelize";
import { Booking } from "../models/index.js";
import { BLOCKING_BOOKING_STATUSES } from "./property.service.js";

/**
 * Blocking stays overlapping [from, to) for calendar / picker UI.
 */
export async function listBlockedRangesForProperty(propertyId, from, to) {
  const rows = await Booking.findAll({
    where: {
      propertyId,
      status: { [Op.in]: BLOCKING_BOOKING_STATUSES },
      checkIn: { [Op.lt]: to },
      checkOut: { [Op.gt]: from },
    },
    attributes: ["checkIn", "checkOut", "status"],
    order: [["checkIn", "ASC"]],
  });
  return rows.map((r) => {
    const j = r.get({ plain: true });
    return { checkIn: j.checkIn, checkOut: j.checkOut, status: j.status };
  });
}
