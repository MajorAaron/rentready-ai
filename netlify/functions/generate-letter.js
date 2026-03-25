exports.handler = async (event) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };

  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers, body: "" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: JSON.stringify({ error: "Method not allowed" }) };

  try {
    const { tenantName, landlordName, propertyAddress, state, depositAmount, moveOutDate, situation, landlordClaims } = JSON.parse(event.body);

    const prompt = `You are an expert tenant rights attorney. Generate a formal, professional security deposit demand letter for the following situation. The letter should be assertive but professional, cite specific state laws, and include appropriate deadlines.

DETAILS:
- Tenant Name: ${tenantName || "[TENANT NAME]"}
- Landlord/Property Manager: ${landlordName || "[LANDLORD NAME]"}
- Property Address: ${propertyAddress || "[PROPERTY ADDRESS]"}
- State: ${state}
- Deposit Amount: $${depositAmount}
- Move-Out Date: ${moveOutDate || "[MOVE-OUT DATE]"}
- Situation: ${situation}
- Landlord's Claims: ${landlordClaims || "None specified"}

Generate the letter in this JSON format:
{
  "letter": "The full formal demand letter text with proper formatting, paragraphs separated by \\n\\n",
  "sendVia": "Recommended method to send (certified mail, etc.)",
  "deadline": "Suggested response deadline to include",
  "nextSteps": ["What to do if no response", "Small claims court filing info", "Other escalation options"]
}

Make the letter legally sound, reference specific state statutes, and include clear deadlines. Use today's date: ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}.`;

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.5, maxOutputTokens: 4096, responseMimeType: "application/json" },
        }),
      }
    );

    const data = await geminiRes.json();
    if (!data.candidates?.[0]) throw new Error("No AI response");

    let result;
    try {
      result = JSON.parse(data.candidates[0].content.parts[0].text);
    } catch {
      result = { letter: data.candidates[0].content.parts[0].text, sendVia: "Certified mail", deadline: "14 days", nextSteps: ["File in small claims court"] };
    }

    return { statusCode: 200, headers, body: JSON.stringify({ success: true, ...result }) };
  } catch (err) {
    console.error("Letter generation error:", err);
    return { statusCode: 500, headers, body: JSON.stringify({ error: "Letter generation failed." }) };
  }
};
