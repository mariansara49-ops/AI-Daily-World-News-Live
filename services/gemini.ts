
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { NewsArticle, NewsCategory } from "../types";

const API_KEY = process.env.API_KEY || "";

export class GeminiService {
  private ai: GoogleGenAI;

  constructor() {
    this.ai = new GoogleGenAI({ apiKey: API_KEY });
  }

  async fetchLatestNews(category: string): Promise<{ articles: NewsArticle[], sources: any[] }> {
    return this.queryNews(`the top 5 latest and most significant daily news stories for the category: ${category}`, category);
  }

  async searchByKeyword(keyword: string): Promise<{ articles: NewsArticle[], sources: any[] }> {
    return this.queryNews(`the latest news and significant stories regarding: ${keyword}`, `Search: ${keyword}`);
  }

  async fetchRelatedArticles(article: NewsArticle): Promise<NewsArticle[]> {
    const context = `related stories to "${article.title}" in the category of ${article.category}. Find 3 alternative perspectives or follow-up developments.`;
    const { articles } = await this.queryNews(context, article.category);
    // Filter out the current article if it appears in results
    return articles.filter(a => a.title !== article.title).slice(0, 3);
  }

  private async queryNews(queryContext: string, displayCategory: string): Promise<{ articles: NewsArticle[], sources: any[] }> {
    const prompt = `Search for ${queryContext}. 
    Provide the response in a structured JSON format with:
    - title
    - a concise 2-sentence summary
    - timestamp (ISO format)
    - sourceUrl
    - suggested placeholder image keywords
    - short analysis of why this matters today.`;

    const response = await this.ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              timestamp: { type: Type.STRING },
              sourceUrl: { type: Type.STRING },
              imageKeywords: { type: Type.STRING },
              analysis: { type: Type.STRING }
            },
            required: ["title", "summary", "timestamp", "sourceUrl", "imageKeywords"]
          }
        }
      }
    });

    const articlesJson = JSON.parse(response.text || "[]");
    const groundingSources = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];

    const articles = articlesJson.map((item: any, index: number) => ({
      id: `${displayCategory}-${index}-${Math.random().toString(36).substr(2, 9)}`,
      title: item.title,
      summary: item.summary,
      category: displayCategory,
      timestamp: item.timestamp,
      sourceUrl: item.sourceUrl,
      imageUrl: `https://picsum.photos/seed/${encodeURIComponent(item.title)}/800/450`,
      content: item.analysis
    }));

    return { articles, sources: groundingSources };
  }

  async generateSpeech(text: string): Promise<Uint8Array | null> {
    try {
      const response = await this.ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: `News Anchor Broadcast: ${text}` }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) return null;
      
      return this.decodeBase64(base64Audio);
    } catch (error) {
      console.error("TTS generation failed:", error);
      return null;
    }
  }

  async generateImage(prompt: string): Promise<string | null> {
    try {
      const genAI = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const response = await genAI.models.generateImages({
        model: 'imagen-4.0-generate-001',
        prompt: `A high-quality, professional photojournalism style editorial photograph for a news article about: ${prompt}. Realistic lighting, cinematic composition.`,
        config: {
          numberOfImages: 1,
          outputMimeType: 'image/jpeg',
          aspectRatio: '16:9',
        },
      });

      const base64 = response.generatedImages[0].image.imageBytes;
      return `data:image/jpeg;base64,${base64}`;
    } catch (error) {
      console.error("Image generation failed:", error);
      return null;
    }
  }

  private decodeBase64(base64: string): Uint8Array {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes;
  }
}

export const geminiService = new GeminiService();
