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
    const { state, depositAmount, moveInDate, moveOutDate, situation, landlordClaims } = JSON.parse(event.body);

    if (!state || !depositAmount || !situation) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: "Missing required fields" }) };
    }

    const prompt = `You are RentReady AI, an expert legal assistant specializing in tenant rights and security deposit recovery in the United States. Analyze this security deposit situation and provide comprehensive, actionable advice.

TENANT'S SITUATION:
- State: ${state}
- Security Deposit Amount: $${depositAmount}
- Move-in Date: ${moveInDate || "Not specified"}
- Move-out Date: ${moveOutDate || "Not specified"}
- Situation Description: ${situation}
- Landlord's Claims/Deductions: ${landlordClaims || "Not specified"}

Please provide a detailed analysis in the following JSON format:
{
  "caseStrength": "Strong/Moderate/Weak",
  "caseStrengthScore": 85,
  "summary": "Brief 2-sentence summary of the case",
  "stateSpecificLaws": {
    "returnDeadline": "Number of days landlord has to return deposit",
    "itemizedStatement": "Whether landlord must provide itemized deductions",
    "penalties": "Penalties for non-compliance (e.g., 2x or 3x deposit)",
    "keyStatute": "The specific statute reference",
    "walkthrough": "Whether a move-out walkthrough is required"
  },
  "analysis": [
    "Key finding 1 about this specific case",
    "Key finding 2",
    "Key finding 3"
  ],
  "recommendedActions": [
    {
      "step": 1,
      "action": "What to do first",
      "details": "Detailed explanation",
      "deadline": "When to do it by"
    }
  ],
  "estimatedRecovery": {
    "depositReturn": "$X",
    "penalties": "$X",
    "totalPotential": "$X"
  },
  "demandLetterPoints": [
    "Key point to include in demand letter 1",
    "Key point 2",
    "Key point 3"
  ]
}

Be specific to the state's laws. Be assertive in protecting tenant rights. Include actual statute references where possible.`;

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 4096,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    const geminiData = await geminiRes.json();

    if (!geminiData.candidates || !geminiData.candidates[0]) {
      throw new Error("No response from AI");
    }

    const aiText = geminiData.candidates[0].content.parts[0].text;
    let analysis;
    try {
      analysis = JSON.parse(aiText);
    } catch {
      analysis = { raw: aiText, caseStrength: "Moderate", summary: "Analysis generated - see details below." };
    }

    // Save to Turso
    try {
      const db = createClient({
        url: process.env.TURSO_DATABASE_URL,
        authToken: process.env.TURSO_AUTH_TOKEN,
      });
      await db.execute({
        sql: "INSERT INTO analyses (state, deposit_amount, situation, ai_response) VALUES (?, ?, ?, ?)",
        args: [state, depositAmount, situation, JSON.stringify(analysis)],
      });
    } catch (dbErr) {
      console.error("DB save error (non-fatal):", dbErr.message);
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ success: true, analysis }),
    };
  } catch (err) {
    console.error("Analysis error:", err);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: "Analysis failed. Please try again." }),
    };
  }
};
