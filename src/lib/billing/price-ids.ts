// Stripe price IDs of AlmiNorwegian (not secrets). The price sold comes from the environment; the build stops if it is not PRICE_ID.
// USD 15.00 a month, for NEW subscriptions (owner, 25 Dec 2026).
export const PRICE_ID = "price_1UqUsbQ5pPhPaj6VNW5IE6Hh";
// USD 12.00 a month. Nobody can buy it any more, but people who have it keep it: their renewals must still be known here.
export const OLD_PRICE_IDS: readonly string[] = ["price_1TsvqXQ5pPhPaj6V16ojeaAa"];
