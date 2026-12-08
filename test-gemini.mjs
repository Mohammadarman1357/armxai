
import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
    console.error("GEMINI_API_KEY is missing!");
    process.exit(1);
}

const ai = new GoogleGenAI({ apiKey });

const models = [
    "gemini-3.5-flash-lite",
    "gemini-3.6-flash",
    "gemini-3.5-flash"
];

for (const model of models) {
    console.log(`\nTesting: ${model}`);

    try {
        const response = await ai.models.generateContent({
            model,
            contents: "Reply with exactly: OK",
        });

        console.log("SUCCESS:", response.text);
    } catch (error) {
        console.log("FAILED:", error.status || error.code);
        console.log("Message:", error.message);
    }
}
