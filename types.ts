
export interface GeneratedTitle {
  khmer: string;
  translated: string;
  meaning: string;
}

export interface LyricSection {
  section: 'Verse' | 'Chorus' | 'Bridge' | 'Outro' | 'Intro' | 'Pre-Chorus' | 'Verse 1' | 'Verse 2' | 'Verse 3';
  content: string;
}

export interface GeneratedSong {
  id: string;
  titles: string[]; // Changed from title: string to titles: string[]
  language: string;
  genre: string;
  mood: string;
  stylePrompt: string;
  lyrics: LyricSection[];
  explanation: string;
  timestamp: number;
  durationMode: 'Short' | 'Medium' | 'Long';
  vocalStyle?: 'Melodic' | 'Rap';
}

export interface VerseStyleConfig {
  verseStyle: string[];
  singStyle: string[];
  instrumStyle: string[];
}

export interface GeneratorParams {
  theme: string;
  genre: string;
  mood: string;
  language: string;
  durationMode: 'Short' | 'Medium' | 'Long';
  vocalType: 'Male' | 'Female' | 'Duet';
  vocalStyle: 'Melodic' | 'Rap';
  customRhymes?: string;
  performanceMode?: 'Solo' | 'Duet';
  khmerInstruments?: string;
  verseStyles?: Record<string, VerseStyleConfig>;
}

export interface VoiceConfig {
  name: string;
  id: string;
}

export const AVAILABLE_VOICES: VoiceConfig[] = [
  { name: 'Zephyr (Male)', id: 'Zephyr' },
  { name: 'Kore (Female)', id: 'Kore' },
  { name: 'Puck (Playful)', id: 'Puck' },
  { name: 'Charon (Deep)', id: 'Charon' },
  { name: 'Fenrir (Strong)', id: 'Fenrir' }
];
