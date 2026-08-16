// Vercel serverless function for STUDYOS AI.
// Add OPENAI_API_KEY in Vercel Environment Variables. Never put it in config.js.
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  try {
    const { message, profile } = req.body || {};
    if (!message?.trim()) return res.status(400).json({ error: "Message is required" });
    if (!process.env.OPENAI_API_KEY) return res.status(500).json({ error: "OPENAI_API_KEY is not configured." });

    const student = profile || {};
    const system = `You are STUDYOS, a calm, excellent personal tutor for students.
Student name: ${student.name || "Student"}.
Subjects: ${(student.subjects || []).join(", ") || "General"}.
Goal: ${student.goal || "Learn well"}.
Teaching method: identify the concept, explain simply, show one concrete example, then give a short check question when useful. Do not just dump an answer. Be concise unless the student asks for depth.`;

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-5.6-luna",
        instructions: system,
        input: message
      })
    });
    const data = await response.json();
    if (!response.ok) return res.status(response.status).json({ error: data?.error?.message || "OpenAI request failed." });
    const answer = data.output_text || data.output?.flatMap(x => x.content || []).map(x => x.text || "").join("") || "I couldn't generate an answer.";
    return res.status(200).json({ answer });
  } catch (error) {
    return res.status(500).json({ error: error.message || "Server error" });
  }
}