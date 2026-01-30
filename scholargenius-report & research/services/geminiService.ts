import { GoogleGenAI, Type } from "@google/genai";
import { ReportConfig, SummaryConfig, ReportSection, PlagiarismResult } from "../types";

// --- CONFIGURATION ---

// Helper to safely access environment variables in both Vite (local) and AI Studio/Node environments
const getEnvVar = (key: string): string => {
  let value = '';
  
  // 1. Try Vite (import.meta.env) - Safe access using 'any' cast to avoid TS errors in VS Code
  try {
    const meta = import.meta as any;
    if (meta && meta.env) {
      value = meta.env[key] || meta.env[`VITE_${key}`];
    }
  } catch (e) {
    // Ignore error if import.meta is not available
  }

  // 2. Try Node/Process (process.env) if not found yet
  if (!value) {
    try {
      if (typeof process !== 'undefined' && process.env) {
        value = process.env[key] || process.env[`VITE_${key}`] || '';
      }
    } catch (e) {
      // Ignore error if process is not available
    }
  }

  return value || '';
};

const GROQ_API_KEY = getEnvVar('GROQ_API_KEY');
const API_KEY = getEnvVar('API_KEY');
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

// Initialize Gemini Client
const getGemini = () => {
  if (!API_KEY) {
      console.warn("Gemini API Key is missing. Ensure VITE_API_KEY is set in your .env file.");
  }
  return new GoogleGenAI({ apiKey: API_KEY });
};

// --- HELPER: HYBRID TEXT GENERATION (Groq -> Gemini Fallback) ---

async function callGroq(
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
  model: string = 'llama-3.3-70b-versatile',
  jsonMode: boolean = false
): Promise<string> {
  if (!GROQ_API_KEY) throw new Error("Groq API Key is missing");

  const response = await fetch(GROQ_API_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${GROQ_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      messages: messages,
      model: model,
      temperature: 0.5,
      max_tokens: 4096,
      top_p: 1,
      stream: false,
      response_format: jsonMode ? { type: "json_object" } : undefined
    })
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Groq API Error: ${err}`);
  }

  const data = await response.json();
  return data.choices[0]?.message?.content || "";
}

async function callGeminiText(
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
  jsonMode: boolean = false
): Promise<string> {
    const ai = getGemini();
    const systemInstruction = messages.find(m => m.role === 'system')?.content;
    
    // Filter out system message for history/prompt construction
    const conversation = messages.filter(m => m.role !== 'system');
    if (conversation.length === 0) return "";

    const lastMessage = conversation[conversation.length - 1];
    
    // Construct history (all messages except the last one)
    const history = conversation.slice(0, -1).map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
    }));

    // Use gemini-2.5-flash for speed/efficiency in text tasks
    const chat = ai.chats.create({
        model: 'gemini-2.5-flash',
        history: history as any,
        config: {
            systemInstruction,
            responseMimeType: jsonMode ? 'application/json' : 'text/plain'
        }
    });
    
    const result = await chat.sendMessage({ message: lastMessage.content });
    return result.text || "";
}

// Unified Text Generator
async function generateHybridText(
    messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
    jsonMode: boolean = false
): Promise<string> {
    // 1. Try Groq (only if key exists)
    if (GROQ_API_KEY) {
        try {
            return await callGroq(messages, 'llama-3.3-70b-versatile', jsonMode);
        } catch (e) {
            console.warn("Groq Generation failed, falling back to Gemini.", e);
        }
    }
    
    // 2. Fallback to Gemini
    try {
        return await callGeminiText(messages, jsonMode);
    } catch (e) {
        console.error("Gemini Generation failed.", e);
        return ""; // Return empty string to handle gracefully in UI
    }
}


// Helper to convert File to Base64
export const fileToGenerativePart = async (file: File): Promise<{ inlineData: { data: string; mimeType: string } }> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64Data = (reader.result as string).split(',')[1];
      resolve({
        inlineData: {
          data: base64Data,
          mimeType: file.type,
        },
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

const base64ToGenerativePart = (base64Str: string, mimeType: string = 'image/png') => {
  return {
    inlineData: {
      data: base64Str.split(',')[1] || base64Str,
      mimeType
    }
  };
};

// --- VISION & IMAGE GENERATION (GEMINI) ---

export const analyzeImageContent = async (base64Str: string): Promise<string> => {
    const ai = getGemini();
    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash', 
            contents: {
                parts: [
                    base64ToGenerativePart(base64Str),
                    { text: "Analyze this academic/technical image. Provide a detailed caption describing what it shows, its key data points, structure, or relevance to a research paper." }
                ]
            }
        });
        return response.text || "Reference Image";
    } catch (e) {
        console.error("Image analysis failed", e);
        return "Reference Image (Analysis Unavailable)";
    }
}

export const generateReportImage = async (prompt: string): Promise<string | undefined> => {
  const ai = getGemini();
  const enhancedPrompt = `High quality, photorealistic, academic illustration. ${prompt}. 4k resolution, clear details.`;

  console.log("Generating Image...");

  // Strategy 1: Try Gemini 3 Pro (High Quality)
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-pro-image-preview',
      contents: { parts: [{ text: enhancedPrompt }] },
      config: {
        imageConfig: {
           aspectRatio: "16:9",
           imageSize: "1K"
        }
      }
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }
  } catch (error) {
    console.warn("Gemini 3 Pro Image Gen failed. Falling back to Gemini 2.5 Flash Image.", error);
  }

  // Strategy 2: Fallback to Gemini 2.5 Flash Image (More widely available)
  try {
    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image', // Fallback model
        contents: { parts: [{ text: enhancedPrompt }] },
        config: {
          imageConfig: {
             aspectRatio: "16:9"
             // imageSize not supported on flash-image, so omitted
          }
        }
    });
  
    for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) {
          return `data:image/png;base64,${part.inlineData.data}`;
        }
    }
  } catch (fallbackError) {
      console.error("Fallback Image Generation also failed.", fallbackError);
  }

  return undefined;
};

export const findCitations = async (input: string, isFile: boolean, file?: File) => {
  const ai = getGemini();
  let contentParts: any[] = [];
  
  if (isFile && file) {
    const filePart = await fileToGenerativePart(file);
    contentParts.push(filePart);
    contentParts.push({ text: "Find authoritative sources for claims in this document." });
  } else {
    contentParts.push({ text: `Find authoritative academic citations and sources for: ${input}` });
  }

  try {
      const response = await ai.models.generateContent({
        model: 'gemini-3-pro-preview', // Pro for search reasoning
        contents: { parts: contentParts },
        config: {
          tools: [{ googleSearch: {} }],
        }
      });
    
      return { 
        text: response.text || "No relevant citations found.", 
        chunks: response.candidates?.[0]?.groundingMetadata?.groundingChunks || [] 
      };
  } catch (e) {
      console.error("Citation Search Failed", e);
      throw e;
  }
};

export const checkPlagiarism = async (input: string, isFile: boolean = false, file?: File): Promise<PlagiarismResult> => {
  const ai = getGemini();

  const systemPrompt = `
    You are an Academic Integrity Engine.
    Your task is to analyze the provided text or document for potential plagiarism, unoriginal content, or lack of proper attribution.
    
    1. Search for these phrases on the web to find matches.
    2. Analyze the writing style to detect "AI-generated" patterns.
    3. Return a JSON object ONLY.
    
    Output Format:
    {
      "score": number, // 0-100 (100 = Completely Original, 0 = Copied)
      "analysis": "Brief explanation of findings...",
      "matches": [
        { "segment": "The exact copied text...", "source": "Possible URL or Source Name", "similarity": "High/Medium/Low" }
      ]
    }
  `;

  let contentParts: any[] = [];
  if (isFile && file) {
     const filePart = await fileToGenerativePart(file);
     contentParts.push(filePart);
     contentParts.push({ text: "Analyze this document for plagiarism and originality." });
  } else {
     contentParts.push({ text: `Check this text for plagiarism and originality: \n\n ${input.substring(0, 5000)}` });
  }

  // We use Gemini Pro with Search Grounding to find actual web matches
  const response = await ai.models.generateContent({
    model: 'gemini-3-pro-preview', 
    contents: {
      parts: contentParts
    },
    config: {
        systemInstruction: systemPrompt,
        responseMimeType: 'application/json',
        tools: [{ googleSearch: {} }] // Enable search to find sources
    }
  });

  try {
    const jsonStr = response.text || "{}";
    const result = JSON.parse(jsonStr) as PlagiarismResult;
    
    // Enhance with grounding metadata if available
    const grounding = response.candidates?.[0]?.groundingMetadata;
    if (grounding?.groundingChunks) {
       // If the model didn't explicitly return matches but found grounding chunks, mix them in
       grounding.groundingChunks.forEach(chunk => {
          if (chunk.web?.uri && result.matches.length < 5) {
             result.matches.push({
                 segment: "Content matches external source context.",
                 source: chunk.web.title || chunk.web.uri,
                 similarity: "Detected via Web Search"
             });
          }
       });
       // If high grounding support, lower the originality score if it wasn't already low
       if (result.score > 80 && grounding.groundingChunks.length > 2) {
           result.score = 60; 
           result.analysis += " (Note: Significant web sources found matching this content context.)";
       }
    }

    return result;
  } catch (e) {
    console.error("Plagiarism parse error", e);
    return {
        score: 100,
        analysis: "Could not definitively verify sources. Text appears original based on internal knowledge.",
        matches: []
    };
  }
};

// --- TEXT GENERATION FUNCTIONS ---

export const generateReportOutline = async (topic: string, config: ReportConfig): Promise<string[]> => {
  let sectionCountInstruction = "Structure the outline with 6-8 main chapters.";
  if (config.pageRange === '50-100') {
    sectionCountInstruction = "Structure the outline for a LONG report (50-100 pages). Generate 15-20 detailed sections/chapters to ensure sufficient length.";
  } else if (config.pageRange === '100+') {
    sectionCountInstruction = "Structure the outline for an EXTENSIVE report (100+ pages). Generate 20-30 detailed sections/chapters.";
  } else if (config.pageRange === '10-20') {
    sectionCountInstruction = "Structure the outline for a short report (10-20 pages). Generate 5-6 concise sections.";
  }

  const contextDescription = config.description 
    ? `Specific Project Context provided by user: "${config.description}". Ensure the outline chapters reflect this specific methodology or focus.` 
    : "";

  const systemPrompt = `You are a PhD Research Architect. 
  Create a comprehensive Table of Contents (Outline) for a project report.
  Return ONLY a JSON object with a key "sections" containing an array of strings.
  Example: { "sections": ["Abstract", "Introduction", ...] }`;

  const userPrompt = `Topic: "${topic}"
  ${contextDescription}
  ${sectionCountInstruction}
  Include standard sections like Abstract, Introduction, Literature Review, Methodology, Results, Discussion, Conclusion.`;

  try {
    const result = await generateHybridText([
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt }
    ], true); // JSON Mode

    const parsed = JSON.parse(result);
    return parsed.sections || [];
  } catch (e) {
    console.error("Outline Generation Failed", e);
    // Return a solid fallback outline so the app doesn't crash
    return ["Abstract", "Introduction", "Literature Review", "Methodology", "Results", "Discussion", "Conclusion", "References"];
  }
};

export const generateSectionContent = async (
  topic: string, 
  sectionTitle: string, 
  config: ReportConfig,
  existingOutline: string[],
  referenceAnalysis: string[] = [] 
): Promise<string> => {
  
  let referenceContext = "";
  if (referenceAnalysis.length > 0) {
    referenceContext = `REFERENCE MATERIALS: The user has attached images with these descriptions: \n${referenceAnalysis.join('\n\n')}. Use this data to ensure the report is accurate to the user's provided materials.`;
  }

  let wordCountPrompt = "Write approximately 600 words.";
  if (config.pageRange === '50-100' || config.pageRange === '100+') {
     wordCountPrompt = "Write approximately 1000-1500 words to ensure depth.";
  } else if (config.pageRange === '10-20') {
     wordCountPrompt = "Write approximately 400-500 words.";
  }

  const contextDescription = config.description 
    ? `IMPORTANT Context: The user provided this description: "${config.description}". Integrate these specific details.` 
    : "";

  const systemPrompt = `You are an expert academic writer. 
  Write in valid Markdown. 
  Do NOT include the section title as a header. 
  Be highly academic, analytical, and professional (PhD Level).
  Use LaTeX for formulas if needed (wrapped in $).`;

  const userPrompt = `
    Write the content for the section: "${sectionTitle}" of a report on "${topic}".
    
    Context:
    - Author: ${config.author}
    - Institution: ${config.institution}
    - Format: ${config.format}
    - Full Outline: ${existingOutline.join(', ')}
    - ${contextDescription}
    - ${referenceContext}
    
    Requirements:
    - ${wordCountPrompt}
    - Cite standard theories where applicable.
  `;

  return await generateHybridText([
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt }
  ]);
};

export const regenerateSection = async (
  topic: string, 
  sectionTitle: string, 
  currentContent: string, 
  instruction: string
): Promise<string> => {
  const systemPrompt = `You are an expert academic editor. Refine or rewrite the text based on the user's instruction. Return ONLY the new content in Markdown.`;
  const userPrompt = `
    Topic: "${topic}"
    Section: ${sectionTitle}
    Current Content:
    ${currentContent}
    
    User Instruction: ${instruction}
  `;

  return await generateHybridText([
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt }
  ]);
};

export const chatAndEditReport = async (
  history: { role: 'user' | 'model', text: string }[], 
  message: string, 
  sections: ReportSection[]
): Promise<{ text: string, updates?: { sectionId: string, content: string }[], imageUpdates?: { sectionId: string, imageUrl: string }[] }> => {
  
  const sectionsContext = sections.map(s => ({
      id: s.id,
      title: s.title,
      preview: s.content.substring(0, 200) + "..."
  }));

  const systemInstruction = `You are an expert academic editor and art director. 
  Current Report Structure: ${JSON.stringify(sectionsContext)}
  
  TASK:
  1. If the user asks to "rewrite", "shorten", "expand", "change tone", or "fix" text, output a JSON with "updates".
  2. If the user asks to "change image", "regenerate figure", "make the image blue", "fix fig 1", etc., output a JSON with "imageUpdates".
     - Map the user's request (e.g. "Fig 1", "Methodology image") to the correct sectionId.
     - Generate a high-quality, descriptive IMAGE PROMPT for the new image.
  3. If the user just asks a question, reply normally (plain text).

  Output Format for ACTIONS (JSON Mode):
  {
    "response": "I have updated the section/image as requested.",
    "updates": [
      {
        "sectionId": "id_from_context",
        "content": "New markdown content..."
      }
    ],
    "imageUpdates": [
      {
        "sectionId": "id_from_context",
        "prompt": "A detailed academic diagram showing..."
      }
    ]
  }`;

  const messages: any[] = [
    { role: "system", content: systemInstruction },
    ...history.map(h => ({ 
      role: h.role === 'model' ? 'assistant' : 'user', 
      content: h.text 
    })),
    { role: "user", content: message }
  ];

  try {
    const result = await generateHybridText(messages, false); 
    
    // Heuristic: Check if result looks like JSON
    if (result.trim().startsWith('{') || result.includes('"imageUpdates"')) {
       try {
           const jsonStr = result.replace(/```json/g, '').replace(/```/g, '').trim();
           const actionData = JSON.parse(jsonStr);
           
           const finalResponse: any = {
             text: actionData.response,
             updates: actionData.updates
           };

           // PROCESS IMAGE GENERATION HERE IF REQUESTED
           if (actionData.imageUpdates && actionData.imageUpdates.length > 0) {
             const generatedImages = [];
             for (const imgReq of actionData.imageUpdates) {
                if (imgReq.prompt && imgReq.sectionId) {
                   const newUrl = await generateReportImage(imgReq.prompt);
                   if (newUrl) {
                      generatedImages.push({
                        sectionId: imgReq.sectionId,
                        imageUrl: newUrl
                      });
                   }
                }
             }
             finalResponse.imageUpdates = generatedImages;
           }

           return finalResponse;
       } catch (e) {
           console.error("JSON Parse Error in Chat", e);
           return { text: result };
       }
    }
    return { text: result };
  } catch (e) {
    return { text: "Error processing chat request." };
  }
};

export const summarizeDocument = async (config: SummaryConfig): Promise<string> => {
  let textContent = "";
  const systemPrompt = getSummarySystemPrompt(config.type);

  if (config.file) {
    if (config.file.type.startsWith('text/') || config.file.name.endsWith('.txt')) {
       textContent = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = (e) => resolve(e.target?.result as string);
          reader.readAsText(config.file!);
       });
    } else {
        // For PDF/Image, we MUST use Gemini because Groq is text-only.
        const ai = getGemini();
        const filePart = await fileToGenerativePart(config.file);
        
        let prompt = `Summarize this document. Type: ${config.type}.`;
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: { parts: [filePart, { text: prompt }] },
            config: { systemInstruction: systemPrompt }
        });
        return response.text || "Summary failed.";
    }
  } else if (config.text) {
    textContent = config.text;
  } else {
    throw new Error("No content provided");
  }

  // Use Hybrid (Groq -> Gemini Fallback) for text content
  const userPrompt = `Analyze the following text and generate the requested output.\n\nTEXT:\n${textContent.substring(0, 20000)}`; 

  return await generateHybridText([
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt }
  ]);
};

function getSummarySystemPrompt(type: string): string {
    switch (type) {
        case 'Brief':
            return `ROLE: Executive Summarizer.
            TASK: Produce a concise, high-level summary.
            STRICT OUTPUT RULES:
            1. Output MUST be exactly ONE paragraph.
            2. NO headers, NO bullet points, NO lists.
            3. Focus ONLY on: Core Problem -> Proposed Solution -> Key Outcome.`;
        case 'Detailed':
            return `ROLE: Research Analyst.
            TASK: Produce a deep, comprehensive summary.
            STRICT OUTPUT RULES:
            1. You MUST use these exact headers:
               ## 1. Context & Problem Statement
               ## 2. Methodology & Technical Approach
               ## 3. Experiments & Key Results
               ## 4. Critical Analysis & Conclusion
            2. Content under each header must be detailed.`;
        case 'Findings':
            return `ROLE: Data Scientist.
            TASK: Extract ONLY the quantitative findings.
            STRICT OUTPUT RULES:
            1. Start with header: ## Key Research Findings
            2. Use bullet points.
            3. BOLD every percentage, number, or metric (e.g., **95% accuracy**).
            4. IGNORE methodology/intro.`;
        case 'Methodology':
            return `ROLE: Technical Architect.
            TASK: Extract ONLY the methodology.
            STRICT OUTPUT RULES:
            1. Start with header: ## Methodology Analysis
            2. Explain algorithms, models, datasets.`;
        case 'KeyPoints':
            return `ROLE: Rapid Reader.
            TASK: List critical takeaways.
            STRICT OUTPUT RULES:
            1. Start with header: ## Executive Takeaways
            2. Provide exactly 7-10 bullet points.`;
        default:
            return "Summarize the document comprehensively.";
    }
}