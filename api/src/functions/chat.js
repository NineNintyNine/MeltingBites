const { app } = require("@azure/functions");
const Anthropic = require("@anthropic-ai/sdk");
const { buildSystemPrompt, orderTool } = require("../prompt");

const MODEL = process.env.CLAUDE_MODEL || "claude-haiku-5-5";
const MAX_TURNS = 30; // messages kept from the conversation
const MAX_CHARS = 2000; // per customer message

let client;
const getClient = () => (client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }));

const LABELS = {
  customer_name: "Name",
  contact: "Contact",
  items: "Order",
  date_needed: "Date needed",
  fulfillment: "Pickup / delivery",
  estimated_price: "Estimated price",
  notes: "Notes",
};

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Emails the order to the baker using Resend (https://resend.com).
// Needs RESEND_API_KEY and ORDER_EMAIL_TO. ORDER_EMAIL_FROM is optional:
// without your own domain, Resend's test sender can only email the address
// you signed up to Resend with.
async function emailOrder(order) {
  const rows = Object.entries(LABELS)
    .filter(([k]) => order[k])
    .map(([k, label]) => `<tr><td style="padding:4px 12px 4px 0;color:#724747"><b>${label}</b></td><td style="padding:4px 0">${escapeHtml(order[k])}</td></tr>`)
    .join("");
  const contact = String(order.contact || "");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.ORDER_EMAIL_FROM || "Melting Bites Orders <onboarding@resend.dev>",
      to: process.env.ORDER_EMAIL_TO.split(",").map((s) => s.trim()),
      subject: `New order request: ${order.customer_name} – ${order.date_needed}`,
      html: `<h2 style="color:#724747">New Melting Bites order request</h2><table>${rows}</table><p>Reply to the customer to confirm the details, final price and payment.</p>`,
      // If the customer gave an email, hitting Reply goes straight to them.
      ...(/^\S+@\S+\.\S+$/.test(contact) ? { reply_to: contact } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

// Sends the order to the baker's own WhatsApp using CallMeBot
// (https://www.callmebot.com). Needs WHATSAPP_PHONE (with country code,
// e.g. +14255551234) and WHATSAPP_APIKEY (sent to you by the CallMeBot bot).
async function whatsappOrder(order) {
  const lines = Object.entries(LABELS)
    .filter(([k]) => order[k])
    .map(([k, label]) => `*${label}:* ${order[k]}`);
  const text = `🍰 *New Melting Bites order request*\n\n${lines.join("\n")}`;
  const url =
    "https://api.callmebot.com/whatsapp.php?" +
    new URLSearchParams({ phone: process.env.WHATSAPP_PHONE, apikey: process.env.WHATSAPP_APIKEY, text });
  const res = await fetch(url);
  const body = await res.text();
  if (!res.ok || /error|invalid/i.test(body)) throw new Error(`CallMeBot ${res.status}: ${body.slice(0, 200)}`);
}

// Sends a new order request to the baker: by email (Resend), WhatsApp
// (CallMeBot) and/or ORDER_WEBHOOK_URL (Discord, Slack, Teams), whichever are
// configured. Always written to the log too.
async function submitOrder(order, context) {
  const text =
    `New Melting Bites order request\n` +
    Object.entries(order).map(([k, v]) => `${LABELS[k] || k}: ${v}`).join("\n");
  context.log(text);

  const sends = [];
  if (process.env.RESEND_API_KEY && process.env.ORDER_EMAIL_TO) sends.push(emailOrder(order));
  if (process.env.WHATSAPP_PHONE && process.env.WHATSAPP_APIKEY) sends.push(whatsappOrder(order));
  if (process.env.ORDER_WEBHOOK_URL) {
    sends.push(
      fetch(process.env.ORDER_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // "content" is read by Discord, "text" by Slack/Teams/Power Automate.
        body: JSON.stringify({ content: text, text, order }),
      }).then((r) => { if (!r.ok) throw new Error(`webhook ${r.status}`); })
    );
  }
  if (!sends.length) {
    context.warn("No order destination configured (set RESEND_API_KEY + ORDER_EMAIL_TO).");
    return { ok: true, note: "Request recorded." };
  }

  const results = await Promise.allSettled(sends);
  results.filter((r) => r.status === "rejected").forEach((r) => context.error("Order send failed", r.reason));
  return results.some((r) => r.status === "fulfilled")
    ? { ok: true, note: "Request sent to the baker." }
    : { ok: false, note: "Could not send automatically; ask the customer to try again later." };
}

function cleanMessages(raw) {
  if (!Array.isArray(raw)) return null;
  const msgs = raw
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, MAX_CHARS) }))
    .filter((m) => m.content)
    .slice(-MAX_TURNS);
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") return null;
  return msgs;
}

async function chat(request, context) {
  if (!process.env.ANTHROPIC_API_KEY) {
    context.error("ANTHROPIC_API_KEY is not set");
    return { status: 500, jsonBody: { error: "The assistant isn't configured yet." } };
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return { status: 400, jsonBody: { error: "Invalid JSON" } };
  }
  const messages = cleanMessages(body?.messages);
  if (!messages) return { status: 400, jsonBody: { error: "Send a non-empty messages array ending with a user message." } };

  const today = new Date().toLocaleDateString("en-US", {
    timeZone: "America/Los_Angeles", weekday: "long", year: "numeric", month: "long", day: "numeric",
  });
  const system = buildSystemPrompt(today);
  let orderSubmitted = false;

  try {
    // Up to 3 rounds so the model can call the order tool and then reply.
    for (let i = 0; i < 3; i++) {
      const res = await getClient().messages.create({
        model: MODEL,
        max_tokens: 700,
        system,
        tools: [orderTool],
        messages,
      });

      if (res.stop_reason !== "tool_use") {
        const reply = res.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
        return { jsonBody: { reply, orderSubmitted } };
      }

      messages.push({ role: "assistant", content: res.content });
      const results = [];
      for (const block of res.content) {
        if (block.type !== "tool_use") continue;
        const result = block.name === orderTool.name
          ? await submitOrder(block.input, context)
          : { ok: false, note: "Unknown tool" };
        if (result.ok) orderSubmitted = true;
        results.push({ type: "tool_result", tool_use_id: block.id, content: JSON.stringify(result) });
      }
      messages.push({ role: "user", content: results });
    }
    return { jsonBody: { reply: "Thanks! The baker will be in touch soon.", orderSubmitted } };
  } catch (err) {
    context.error("Claude request failed", err);
    return { status: 502, jsonBody: { error: "Sorry, the assistant is having trouble right now. Please try again in a moment." } };
  }
}

app.http("chat", { methods: ["POST"], authLevel: "anonymous", route: "chat", handler: chat });

module.exports = { chat, cleanMessages, _setClient: (c) => (client = c) };
