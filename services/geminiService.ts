
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { GeneratorParams, GeneratedSong, LyricSection, GeneratedTitle } from "../types";

const API_KEY = process.env.API_KEY || "";

export const generateLyrics = async (params: GeneratorParams): Promise<GeneratedSong> => {
  const ai = new GoogleGenAI({ apiKey: API_KEY });
  
  const structureGuide = {
    Short: "Intro, Verse, Chorus, Outro (approx 1.5 mins)",
    Medium: "Intro, Verse 1, Chorus, Verse 2, Chorus, Outro (approx 3 mins)",
    Long: "Intro, Verse 1, Chorus, Verse 2, Chorus, Bridge, Chorus, Outro (Full multi-minute radio edit, approx 4-5 mins)"
  }[params.durationMode];

  const prompt = `
    As a professional songwriter and music producer, generate a full song structure and style prompt based on:
    Theme: ${params.theme}
    Genre: ${params.genre}
    Mood: ${params.mood}
    Vocal Type: ${params.vocalType} (Write lyrics suitable for a ${params.vocalType} singer)
    Vocal Style: ${params.vocalStyle} (If Rap, write rhythmic, fast-paced bars with strong rhyme schemes. If Melodic, write standard singing lyrics.)
    Performance Mode: ${params.performanceMode || 'Solo'} ${params.performanceMode === 'Duet' ? '(Write as a duet/collaboration with two singers alternating lines or verses. Label sections like [Verse 1 - Singer A], [Verse 2 - Singer B], etc.)' : ''}
    ${params.khmerInstruments && params.khmerInstruments !== 'None' ? `Khmer Instruments: ${params.khmerInstruments} (CRITICAL: Include this specific traditional Cambodian instrument/ensemble in the stylePrompt tags, e.g., [${params.khmerInstruments}, Traditional Cambodian, Southeast Asian Folk]).` : ''}
    Language: ${params.language}
    ${params.language.includes('+') ? `CRITICAL: This is a mixed-language song. Seamlessly blend ${params.language.split(' + ')[0]} and ${params.language.split(' + ')[1]} within the verses and chorus. ${params.performanceMode === 'Duet' ? 'Since this is a duet, have Singer A sing in one language and Singer B sing in the other, or mix them dynamically.' : 'For Rap, switch languages between bars or within punchlines.'}` : ''}
    ${params.customRhymes ? `MUST INCLUDE THESE RHYMES/WORDS: ${params.customRhymes}. Make sure to use these specific words at the end of lines to create rhymes.` : ''}
    Target Length: ${params.durationMode} (${structureGuide})
    
    ${params.verseStyles && Object.values(params.verseStyles).some(s => s.verseStyle.length > 0 || s.singStyle.length > 0 || s.instrumStyle.length > 0) ? `
    CRITICAL VERSE STYLING INSTRUCTIONS:
    Apply the following specific styles to the verses as requested:
    ${Object.entries(params.verseStyles).map(([verse, styles]) => {
      const parts = [];
      if (styles.verseStyle.length > 0) parts.push(`Language/Style: ${styles.verseStyle.join(', ')}`);
      if (styles.singStyle.length > 0) parts.push(`Vocal Delivery: ${styles.singStyle.join(', ')}`);
      if (styles.instrumStyle.length > 0) parts.push(`Instrumental/Beat: ${styles.instrumStyle.join(', ')}`);
      return parts.length > 0 ? `- ${verse}: ${parts.join(' | ')}` : '';
    }).filter(Boolean).join('\n    ')}
    Make sure to reflect these styles in the lyrics, language mixing, and section tags (e.g., [Verse 1: Rap, Beat Drop]).
    ` : ''}

    Provide exactly TWO title options for the song (The main original title and one creative alternative).
    Include a "stylePrompt" optimized for AI music tools like Suno or Udio (tags like [Male Vocals, Catchy, Melodic, etc.]).
    
    CRITICAL INSTRUCTION FOR KHMER:
    If the language is Khmer, you MUST use traditional Khmer poetic structures (like 7 or 4-5-6 patterns) and perfect grammar. 
    Avoid modern slang unless requested. Ensure the lyrics are meaningful and follow standard Cambodian songwriting traditions.
    The lyrics must be written in a way that is easy for a TTS engine to pronounce clearly.

    Provide a comprehensive set of lyrics that feels complete for the chosen duration.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          titles: { 
            type: Type.ARRAY, 
            items: { type: Type.STRING },
            description: "Exactly two title suggestions: one original and one alternative"
          },
          stylePrompt: { type: Type.STRING },
          explanation: { type: Type.STRING },
          lyrics: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                section: { type: Type.STRING },
                content: { type: Type.STRING }
              },
              required: ["section", "content"]
            }
          }
        },
        required: ["titles", "stylePrompt", "lyrics", "explanation"]
      }
    }
  });

  const result = JSON.parse(response.text);
  
  return {
    ...result,
    id: crypto.randomUUID(),
    language: params.language,
    genre: params.genre,
    mood: params.mood,
    durationMode: params.durationMode,
    vocalStyle: params.vocalStyle,
    timestamp: Date.now()
  };
};

export const processBatchFile = async (file: File, targetLanguage: string): Promise<string> => {
  const ai = new GoogleGenAI({ apiKey: API_KEY });
  
  const toBase64 = (file: File): Promise<string> => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = error => reject(error);
  });

  const base64Data = await toBase64(file);
  const mimeType = file.type || 'text/plain';
  
  const prompt = `
    You are a professional translator and subtitle generator.
    I have provided a file (it could be an audio, video, or subtitle text file).
    Please transcribe (if audio/video) and translate the content into ${targetLanguage}.
    
    CRITICAL INSTRUCTIONS:
    1. If the target language is Khmer, you MUST use standard, clear, and correct Khmer Unicode characters (suitable for Khmer Battombang font).
    2. Output the result in a standard LRC format (with timestamps like [00:00.00] if you can infer them, or just sequential timestamps if it's a plain text/audio without clear timing). 
    3. If it's an existing subtitle file (like SRT/VTT), preserve the timing but convert the format to LRC format.
    4. The user specifically requested to convert to ".rzlrc" format. For the purpose of this output, please provide standard LRC format text, which the system will save as a .rzlrc file.
    
    Format the output as plain text LRC content. Do not wrap in markdown code blocks if possible, just the raw text.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3.1-flash-preview",
    contents: {
      parts: [
        {
          inlineData: {
            data: base64Data,
            mimeType: mimeType
          }
        },
        { text: prompt }
      ]
    }
  });

  return response.text?.replace(/```[a-z]*\n/g, '').replace(/```/g, '').trim() || '';
};

export const translateLyrics = async (lyrics: LyricSection[], targetLanguage: string): Promise<LyricSection[]> => {
  const ai = new GoogleGenAI({ apiKey: API_KEY });
  const prompt = `
    Translate the following song lyrics into ${targetLanguage}.
    Maintain the exact same section tags (Verse, Chorus, etc.) and the same number of sections.
    Return ONLY a JSON array of objects with "section" and "content" properties.
    
    Lyrics:
    ${JSON.stringify(lyrics)}
  `;
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            section: { type: Type.STRING },
            content: { type: Type.STRING }
          },
          required: ["section", "content"]
        }
      }
    }
  });
  return JSON.parse(response.text);
};

export const generateTitles = async (theme: string, rhymeWord: string, language: string): Promise<GeneratedTitle[]> => {
  const ai = new GoogleGenAI({ apiKey: API_KEY });
  const prompt = `
    Act as a master Cambodian poet and award-winning lyricist.
    Generate 5 highly creative, profoundly meaningful, and emotionally deep song titles based on the theme: "${theme}".
    
    CRITICAL INSTRUCTIONS FOR QUALITY AND DEPTH:
    1. The core meaning MUST have a deep Khmer cultural and poetic essence (អត្ថន័យបែបខ្មែរជ្រៅជ្រះ).
    2. The titles MUST be SHORT and CONCISE (បែបខ្លីៗ) — ideally 2 to 5 words maximum. Do not write long sentences.
    3. Use rich, high-level Khmer vocabulary (ពាក្យកាព្យ, ពាក្យអក្សរសិល្ប៍) for the Khmer version to make it sound like a timeless masterpiece. Ensure the spelling is perfectly correct according to the Chuon Nath dictionary.
    ${rhymeWord ? `4. The Khmer title MUST rhyme with or end with the exact sound of the word "${rhymeWord}". The rhyme must feel natural and not forced.` : ''}
    5. Provide the title in Khmer, a short poetic translation into ${language}, AND a full explanation of the deep meaning (អត្ថន័យពេញ) behind the title.
    
    Return ONLY a JSON array of objects, where each object has "khmer", "translated", and "meaning" string properties.
  `;
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: { 
          type: Type.OBJECT,
          properties: {
            khmer: { type: Type.STRING },
            translated: { type: Type.STRING },
            meaning: { type: Type.STRING }
          },
          required: ["khmer", "translated", "meaning"]
        }
      }
    }
  });
  return JSON.parse(response.text);
};

export const generateSpeech = async (text: string, voiceName: string, language: string, vocalStyle: string = 'Melodic'): Promise<Uint8Array> => {
  const ai = new GoogleGenAI({ apiKey: API_KEY });
  
  const isRap = vocalStyle === 'Rap';
  const isKhmer = language.includes('Khmer');
  const isMixed = language.includes('+');
  
  // High-fidelity instructions for Khmer TTS
  const khmerInstruction = isKhmer 
    ? (isRap 
        ? `Rap this ${language} song text with a strong rhythmic flow, fast pace, and hip-hop attitude. ${isMixed ? 'Seamlessly transition between the languages with a natural flow.' : ''} Emphasize the rhymes and keep a steady beat in your delivery. Articulate clearly but with a rapper's swagger.` 
        : `Read this ${language} song text slowly and extremely clearly. ${isMixed ? 'Pronounce both languages naturally.' : ''} Articulate every consonant cluster and vowel length perfectly. Follow the natural poetic rhythm to achieve 100% clarity. Do not rush. Speak like a professional singer or radio presenter.`)
    : (isRap 
        ? "Rap these lyrics with a strong rhythmic flow, fast pace, and hip-hop attitude. Emphasize the rhymes and keep a steady beat." 
        : "Read these lyrics with emotion matching the mood of a professional singer.");

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text: `${khmerInstruction}\n\nLyrics:\n${text}` }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) throw new Error("No audio data received");
  
  return decode(base64Audio);
};

function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}
