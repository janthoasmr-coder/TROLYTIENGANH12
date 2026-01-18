import { GoogleGenAI, Content, Part } from "@google/genai";
import { SYSTEM_INSTRUCTION } from "../constants";
import { ChatMessage, GeminiResponse, MockTestStructure } from "../types";

class GeminiService {
  private ai: GoogleGenAI;
  private modelId = 'gemini-3-flash-preview'; 

  constructor() {
    // Process.env.API_KEY is assumed to be injected by the environment
    this.ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  }

  async sendMessage(
    currentMessage: string, 
    history: ChatMessage[],
    image?: { data: string; mimeType: string }
  ): Promise<GeminiResponse> {
    
    // Convert history to Gemini format
    const chatHistory: Content[] = history.map(msg => {
      const parts: Part[] = [{ text: msg.text }];
      
      // If history message had an image, include it for context
      if (msg.image && msg.mimeType) {
        // Strip the data:image/xyz;base64, prefix if present for the API call
        const base64Data = msg.image.split(',')[1] || msg.image;
        parts.push({
          inlineData: {
            mimeType: msg.mimeType,
            data: base64Data
          }
        });
      }
      
      return {
        role: msg.role,
        parts: parts
      };
    });

    // Prepare current message parts
    const currentParts: Part[] = [{ text: currentMessage }];
    if (image) {
      const base64Data = image.data.split(',')[1] || image.data;
      currentParts.push({
        inlineData: {
          mimeType: image.mimeType,
          data: base64Data
        }
      });
    }

    // Add specific instruction for JSON if user asks for mocktest
    let finalPromptParts = currentParts;
    if (currentMessage.includes('/mocktest')) {
      finalPromptParts = [
        ...currentParts, 
        { text: " \nIMPORTANT: Generate the full 40-question test in the strict JSON format specified in your system instructions. Do NOT use markdown code blocks if possible, or strictly use ```json. Ensure NO trailing commas and NO comments inside the JSON." }
      ];
    }

    try {
      const response = await this.ai.models.generateContent({
        model: this.modelId,
        contents: [
          ...chatHistory,
          { role: 'user', parts: finalPromptParts }
        ],
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          temperature: 0.7,
          tools: [{ googleSearch: {} }] 
        }
      });

      const responseText = response.text || "Sorry, I couldn't generate a response.";
      
      // Try to parse JSON for mock tests
      const mockTestData = this.extractMockTestJSON(responseText);

      return {
        text: mockTestData ? "I have generated a mock test for you based on the GDPT 2018 structure. Please complete it below." : responseText,
        mockTestData
      };

    } catch (error) {
      console.error("Gemini API Error:", error);
      throw error;
    }
  }

  private extractMockTestJSON(text: string): MockTestStructure | undefined {
    let jsonContent = '';

    // Strategy 1: Look for markdown code blocks
    const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (codeBlockMatch) {
      jsonContent = codeBlockMatch[1];
    } else {
      // Strategy 2: Look for the first opening brace and last closing brace
      const firstBrace = text.indexOf('{');
      const lastBrace = text.lastIndexOf('}');
      
      if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        jsonContent = text.substring(firstBrace, lastBrace + 1);
      }
    }

    if (!jsonContent) return undefined;

    try {
      return this.parseAndValidate(jsonContent);
    } catch (e) {
      console.warn("Direct JSON parse failed, attempting cleanup...", e);
      try {
        // Cleanup: remove JS comments and trailing commas
        let cleaned = jsonContent
          .replace(/\/\/.*$/gm, '') // Remove single-line comments
          .replace(/\/\*[\s\S]*?\*\//g, '') // Remove multi-line comments
          .replace(/,\s*([\]}])/g, '$1'); // Remove trailing commas

        return this.parseAndValidate(cleaned);
      } catch (e2) {
        console.warn("Failed to parse Mock Test JSON after cleanup", e2);
        return undefined;
      }
    }
  }

  private parseAndValidate(jsonString: string): MockTestStructure {
    const parsed = JSON.parse(jsonString);
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.questions)) {
      return parsed as MockTestStructure;
    }
    throw new Error("Invalid MockTestStructure");
  }
}

export const geminiService = new GeminiService();