const { createClient } = require("@libsql/client");

exports.handler = async (event) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  try {
    const { email, name, state } = JSON.parse(event.body);

    if (!email) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: "Email is required" }) };
    }

    const db = createClient({
      url: process.env.TURSO_DATABASE_URL,
      authToken: process.env.TURSO_AUTH_TOKEN,
    });

    await db.execute({
      sql: "INSERT OR IGNORE INTO subscribers (email, name, state) VALUES (?, ?, ?)",
      args: [email, name || null, state || null],
    });

    // Send thank you email via Resend
    try {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        },
        body: JSON.stringify({
          from: "RentReady AI <onboarding@resend.dev>",
          to: email,
          subject: "Welcome to RentReady AI - Your Deposit Protection Starts Now",
          html: `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#0F172A;font-family:Arial,sans-serif;">
<div style="max-width:600px;margin:0 auto;padding:40px 20px;">
  <div style="text-align:center;margin-bottom:30px;">
    <h1 style="color:#10B981;font-size:28px;margin:0;">RentReady AI</h1>
    <p style="color:#64748B;font-size:14px;margin-top:4px;">Security Deposit Protection</p>
  </div>
  <div style="background:#1E293B;border-radius:16px;padding:32px;border:1px solid #334155;">
    <h2 style="color:#F1F5F9;font-size:22px;margin:0 0 16px;">Welcome${name ? ", " + name : ""}!</h2>
    <p style="color:#94A3B8;font-size:15px;line-height:1.6;margin:0 0 20px;">
      Thanks for joining RentReady AI. You now have access to our AI-powered security deposit analyzer, demand letter generator, and state-specific legal guidance.
    </p>
    <p style="color:#94A3B8;font-size:15px;line-height:1.6;margin:0 0 20px;">
      <strong style="color:#E2E8F0;">Did you know?</strong> Renters lose over $4.4 billion annually in wrongfully withheld security deposits. We're here to make sure that doesn't happen to you.
    </p>
    <div style="background:#0F172A;border-radius:12px;padding:20px;margin:20px 0;">
      <p style="color:#10B981;font-weight:bold;margin:0 0 8px;font-size:14px;">WHAT YOU CAN DO NOW:</p>
      <p style="color:#94A3B8;font-size:14px;margin:4px 0;">1. Analyze your deposit situation with AI</p>
      <p style="color:#94A3B8;font-size:14px;margin:4px 0;">2. Generate a professional demand letter</p>
      <p style="color:#94A3B8;font-size:14px;margin:4px 0;">3. Look up your state's deposit laws</p>
      <p style="color:#94A3B8;font-size:14px;margin:4px 0;">4. Get step-by-step recovery guidance</p>
    </div>
    <a href="https://rentready-ai-app.netlify.app" style="display:inline-block;background:linear-gradient(135deg,#10B981,#3B82F6);color:#fff;padding:14px 28px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:15px;">Start Your Analysis</a>
  </div>
  <p style="text-align:center;color:#475569;font-size:12px;margin-top:30px;">
    RentReady AI &bull; Protecting renters' deposits with AI<br>
    <a href="#" style="color:#475569;">Unsubscribe</a>
  </p>
</div>
</body>
</html>`,
        }),
      });
    } catch (emailErr) {
      console.error("Email send error (non-fatal):", emailErr.message);
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ success: true, message: "Successfully subscribed!" }),
    };
  } catch (err) {
    console.error("Subscribe error:", err);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: "Subscription failed. Please try again." }),
    };
  }
};
