// Everything the Melting Bites assistant knows about the shop.
// EDIT THIS FILE to change prices, policies or wording. Push to main and the
// site redeploys with the new info.
//
// Prices below are SAMPLE starting prices, set to sit in the typical range for
// home bakeries around Bothell / the Eastside (roughly $6–10 per serving for
// buttercream celebration cakes, ~$4–5 per cupcake). Adjust to your real prices.

const menu = require("./menu.json");

const shop = {
  name: "Melting Bites",
  type: "Home bakery (made to order in a home kitchen)",
  location: "Bothell, Washington",

  cakeSizes: [
    { size: '6" round, 2 layers', serves: "8–10", price: 65 },
    { size: '8" round, 2 layers', serves: "16–20", price: 85 },
    { size: '10" round, 2 layers', serves: "28–35", price: 125 },
    { size: 'Two-tier (6" on 8")', serves: "25–30", price: 195 },
  ],
  cupcakes: [
    { item: "Half dozen cupcakes (one flavor)", price: 26 },
    { item: "Dozen cupcakes (up to 2 flavors)", price: 48 },
  ],
  extras: [
    { item: "Premium flavors (Ferrero Rocher, Pistachio, Matcha, Chocolate Orange Ganache)", price: "+$10 per cake, +$6 per dozen cupcakes" },
    { item: "Eggless version of any cake", price: "+$5" },
    { item: "Simple message piped on cake", price: "free" },
    { item: "Custom decoration (fresh flowers, drip, toppers, themed designs)", price: "from +$20, quoted per design" },
  ],

  ordering: {
    leadTime:
      "Single-tier cakes and cupcakes: at least 3 days' notice. Tiered or heavily decorated cakes: at least 2 weeks. Rush orders may be possible; the baker will confirm.",
    howToOrder:
      "Customers can place an order request right here in the chat. The baker reviews every request and contacts the customer to confirm details, final price and payment. An order is NOT confirmed until the baker replies.",
    payment: "Payment details are shared by the baker when the order is confirmed.",
    pickup: "Pickup from our home kitchen in Bothell at an agreed time. The exact address is shared when the order is confirmed.",
    delivery: "Local delivery within about 10 miles of Bothell for $15, when available. We do not ship.",
    cancellations: "Please give at least 48 hours' notice to cancel or change an order.",
  },

  allergens:
    "IMPORTANT: Our kitchen uses tree nuts (pistachio, hazelnut and others), peanuts, wheat, dairy, eggs and soy every day. Cross-contact is possible with every item, so we cannot guarantee any product is nut-free or allergen-free, and we do not recommend our products for anyone with a severe allergy. Eggless cakes are egg-free in the recipe but are made in the same kitchen as eggs.",
};

module.exports = { shop, menu };
