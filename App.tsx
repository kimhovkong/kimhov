
import React, { useState, useEffect, useRef } from 'react';
import { generateLyrics, generateSpeech, decodeAudioData, translateLyrics, generateTitles, processBatchFile } from './services/geminiService';
import { GeneratedSong, GeneratorParams, AVAILABLE_VOICES, LyricSection, GeneratedTitle } from './types';

const Navbar = () => (
  <nav className="sticky top-0 z-50 glass-card px-6 py-4 mb-8">
    <div className="max-w-7xl mx-auto flex items-center justify-between">
      <div className="flex items-center gap-2">
        <div className="w-10 h-10 music-gradient rounded-xl flex items-center justify-center">
          <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
          </svg>
        </div>
        <div>
          <h1 className="text-xl font-bold text-gradient">LyricPro AI</h1>
          <p className="text-xs text-slate-400 tracking-wider uppercase">High Clarity Songwriter</p>
        </div>
      </div>
    </div>
  </nav>
);

const Loader = ({ message }: { message: string }) => (
  <div className="flex flex-col items-center justify-center py-20 animate-pulse text-center">
    <div className="w-16 h-16 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mb-4"></div>
    <p className="text-indigo-400 font-medium">{message}</p>
    <p className="text-slate-500 text-sm mt-2">កំពុងបង្កើនគុណភាពសម្លេងឱ្យច្បាស់ ១០០%...</p>
  </div>
);

export default function App() {
  const [params, setParams] = useState<GeneratorParams>({
    theme: '',
    genre: 'Pop',
    mood: 'Happy',
    language: 'Khmer',
    durationMode: 'Medium',
    vocalType: 'Male',
    vocalStyle: 'Melodic',
    performanceMode: 'Solo',
    customRhymes: '',
    khmerInstruments: 'None'
  });
  
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [lastGeneratedAudio, setLastGeneratedAudio] = useState<Uint8Array | null>(null);
  const [selectedVoice, setSelectedVoice] = useState(AVAILABLE_VOICES[0].id);
  const [currentSong, setCurrentSong] = useState<GeneratedSong | null>(null);
  const [selectedTitleIndex, setSelectedTitleIndex] = useState(0);
  const [history, setHistory] = useState<GeneratedSong[]>([]);
  const [translatedLyrics, setTranslatedLyrics] = useState<LyricSection[] | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [showTranslation, setShowTranslation] = useState(false);

  const [titleTheme, setTitleTheme] = useState('');
  const [titleRhyme, setTitleRhyme] = useState('');
  const [titleLanguage, setTitleLanguage] = useState('Khmer');
  const [generatedTitlesList, setGeneratedTitlesList] = useState<GeneratedTitle[]>([]);
  const [isGeneratingTitles, setIsGeneratingTitles] = useState(false);

  const [batchFiles, setBatchFiles] = useState<File[]>([]);
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  const [batchResults, setBatchResults] = useState<{name: string, content: string}[]>([]);
  const [batchLanguage, setBatchLanguage] = useState('Khmer');

  const [isStyleModalOpen, setIsStyleModalOpen] = useState(false);
  const [selectedVerse, setSelectedVerse] = useState('Vers 1');
  const [verseStyles, setVerseStyles] = useState<Record<string, import('./types').VerseStyleConfig>>({
    'Vers 1': { verseStyle: [], singStyle: [], instrumStyle: [] },
    'Vers 2': { verseStyle: [], singStyle: [], instrumStyle: [] },
    'Vers 3': { verseStyle: [], singStyle: [], instrumStyle: [] },
    'Vers 4': { verseStyle: [], singStyle: [], instrumStyle: [] },
  });

  const VERSE_STYLE_OPTIONS = ['Khmer', 'English', 'Chinese', 'Mixed'];
  const SING_STYLE_OPTIONS = ['Sing', 'Rap', 'Melodic Rap', 'Whisper', 'Falsetto', 'Harmony', 'Chant'];
  const INSTRUM_STYLE_OPTIONS = ['Change Beat', 'Change Melody', 'Beat Drop', 'Bass Boost', 'Drum Fill', 'Tempo Up', 'Tempo Down', 'String Layer'];

  const toggleStyle = (verse: string, category: keyof import('./types').VerseStyleConfig, style: string) => {
    setVerseStyles(prev => {
      const currentStyles = prev[verse]?.[category] || [];
      const newStyles = currentStyles.includes(style)
        ? currentStyles.filter(s => s !== style)
        : [...currentStyles, style];
      return {
        ...prev,
        [verse]: {
          ...prev[verse],
          [category]: newStyles
        }
      };
    });
  };

  const getStyleCount = (verse: string) => {
    const styles = verseStyles[verse];
    if (!styles) return 0;
    return styles.verseStyle.length + styles.singStyle.length + styles.instrumStyle.length;
  };

  const audioContextRef = useRef<AudioContext | null>(null);
  const currentSourceRef = useRef<AudioBufferSourceNode | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('lyric_history');
    if (saved) setHistory(JSON.parse(saved));
    return () => {
      stopAudio();
    };
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!params.theme) return;
    stopAudio();
    setIsGenerating(true);
    setLastGeneratedAudio(null);
    try {
      const song = await generateLyrics(params);
      setCurrentSong(song);
      setSelectedTitleIndex(0);
      setTranslatedLyrics(null);
      setShowTranslation(false);
      const updatedHistory = [song, ...history].slice(0, 10);
      setHistory(updatedHistory);
      localStorage.setItem('lyric_history', JSON.stringify(updatedHistory));
    } catch (error) {
      console.error(error);
      alert("Failed to generate lyrics.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePlayAudio = async () => {
    if (!currentSong) return;
    if (isPlaying) {
      stopAudio();
      return;
    }

    setIsSynthesizing(true);
    try {
      // For Khmer, we use a slight delay between lines to improve word clarity
      const separator = currentSong.language === 'Khmer' ? ". . . " : "\n\n";
      const fullText = currentSong.lyrics.map(l => l.content).join(separator);
      const audioData = await generateSpeech(fullText, selectedVoice, currentSong.language, currentSong.vocalStyle || 'Melodic');
      setLastGeneratedAudio(audioData);
      
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      }
      
      const audioBuffer = await decodeAudioData(audioData, audioContextRef.current);
      const source = audioContextRef.current.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContextRef.current.destination);
      
      source.onended = () => setIsPlaying(false);
      
      currentSourceRef.current = source;
      source.start(0);
      setIsPlaying(true);
    } catch (error) {
      console.error(error);
      alert("Failed to play audio.");
    } finally {
      setIsSynthesizing(false);
    }
  };

  const handleTranslate = async () => {
    if (!currentSong) return;
    if (translatedLyrics) {
      setShowTranslation(!showTranslation);
      return;
    }
    setIsTranslating(true);
    try {
      const targetLang = currentSong.language.includes('Khmer') ? 'English' : 'Khmer';
      const translated = await translateLyrics(currentSong.lyrics, targetLang);
      setTranslatedLyrics(translated);
      setShowTranslation(true);
    } catch (error) {
      console.error(error);
      alert("Failed to translate lyrics.");
    } finally {
      setIsTranslating(false);
    }
  };

  const handleGenerateTitles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleTheme.trim()) return;
    setIsGeneratingTitles(true);
    try {
      const results = await generateTitles(titleTheme, titleRhyme, titleLanguage);
      setGeneratedTitlesList(results);
    } catch (error) {
      console.error(error);
      alert("Failed to generate titles.");
    } finally {
      setIsGeneratingTitles(false);
    }
  };

  const handleBatchProcess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (batchFiles.length === 0) return;
    setIsBatchProcessing(true);
    try {
      const results = [];
      for (const file of batchFiles) {
        const content = await processBatchFile(file, batchLanguage);
        results.push({ name: file.name, content });
      }
      setBatchResults(prev => [...prev, ...results]);
      setBatchFiles([]);
    } catch (error) {
      console.error("Batch processing error:", error);
      alert("មានបញ្ហាក្នុងការបកប្រែឯកសារ។ សូមព្យាយាមម្តងទៀត។");
    } finally {
      setIsBatchProcessing(false);
    }
  };

  const convertLrcToSrt = (lrc: string): string => {
    const lines = lrc.split('\n');
    let srtIndex = 1;
    let srtOutput = '';
    
    const timeRegex = /\[(\d{2}):(\d{2})\.(\d{2,3})\]/g;
    const parsedLines: { startSeconds: number, text: string }[] = [];
    
    for (const line of lines) {
      const match = timeRegex.exec(line);
      if (match) {
        const min = parseInt(match[1]);
        const sec = parseInt(match[2]);
        const msStr = match[3].length === 2 ? match[3] + '0' : match[3];
        const ms = parseInt(msStr);
        const startSeconds = min * 60 + sec + ms / 1000;
        const text = line.replace(timeRegex, '').trim();
        if (text) {
          parsedLines.push({ startSeconds, text });
        }
      }
    }
    
    const formatSrtTime = (totalSeconds: number) => {
      const h = Math.floor(totalSeconds / 3600);
      const m = Math.floor((totalSeconds % 3600) / 60);
      const s = Math.floor(totalSeconds % 60);
      const ms = Math.floor((totalSeconds % 1) * 1000);
      return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')},${ms.toString().padStart(3, '0')}`;
    };

    for (let i = 0; i < parsedLines.length; i++) {
      const current = parsedLines[i];
      const next = parsedLines[i + 1];
      
      const startTime = formatSrtTime(current.startSeconds);
      const endTimeSeconds = next ? next.startSeconds : current.startSeconds + 2;
      const endTime = formatSrtTime(endTimeSeconds);
      
      srtOutput += `${srtIndex}\n${startTime} --> ${endTime}\n${current.text}\n\n`;
      srtIndex++;
    }
    
    return srtOutput || lrc;
  };

  const handleDownloadFile = (name: string, content: string, extension: string) => {
    let finalContent = content;
    if (extension === 'srt') {
      finalContent = convertLrcToSrt(content);
    }
    const blob = new Blob([finalContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name.split('.')[0]}.${extension}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadAudio = () => {
    if (!lastGeneratedAudio || !currentSong) return;
    
    const wavBlob = createWavBlob(lastGeneratedAudio);
    const url = URL.createObjectURL(wavBlob);
    const link = document.createElement('a');
    link.href = url;
    const activeTitle = getActiveTitle();
    link.download = `${activeTitle.replace(/\s+/g, '_')}_audio.wav`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const createWavBlob = (pcmData: Uint8Array, sampleRate: number = 24000): Blob => {
    const header = new ArrayBuffer(44);
    const view = new DataView(header);

    // RIFF identifier
    view.setUint32(0, 0x52494646, false); // "RIFF"
    // file length
    view.setUint32(4, 36 + pcmData.length, true);
    // RIFF type
    view.setUint32(8, 0x57415645, false); // "WAVE"
    // format chunk identifier
    view.setUint32(12, 0x666d7420, false); // "fmt "
    // format chunk length
    view.setUint32(16, 16, true);
    // sample format (raw)
    view.setUint16(20, 1, true);
    // channel count
    view.setUint16(22, 1, true);
    // sample rate
    view.setUint32(24, sampleRate, true);
    // byte rate (sample rate * block align)
    view.setUint32(28, sampleRate * 2, true);
    // block align (channel count * bytes per sample)
    view.setUint16(32, 2, true);
    // bits per sample
    view.setUint16(34, 16, true);
    // data chunk identifier
    view.setUint32(36, 0x64617461, false); // "data"
    // data chunk length
    view.setUint32(40, pcmData.length, true);

    return new Blob([header, pcmData], { type: 'audio/wav' });
  };

  const stopAudio = () => {
    if (currentSourceRef.current) {
      currentSourceRef.current.stop();
      currentSourceRef.current = null;
    }
    setIsPlaying(false);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  const getActiveTitle = () => {
    if (!currentSong) return "";
    return currentSong.titles[selectedTitleIndex] || currentSong.titles[0];
  };

  const handleDownload = () => {
    if (!currentSong) return;
    const activeTitle = getActiveTitle();
    const lyricsContent = currentSong.lyrics.map(l => `[${l.section}]\n${l.content}`).join('\n\n');
    const fullText = `${activeTitle}\n\nGenre: ${currentSong.genre}\nMood: ${currentSong.mood}\nDuration: ${currentSong.durationMode}\nLanguage: ${currentSong.language}\n\nLYRICS:\n----------\n${lyricsContent}\n\n----------\nAI MUSIC PROMPT:\n${currentSong.stylePrompt}\n\nGenerated by LyricPro AI - Optimized for 100% Clarity`;
    
    const blob = new Blob([fullText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeTitle.replace(/\s+/g, '_')}_lyrics.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen pb-20">
      <Navbar />

      <main className="max-w-[1600px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-3 space-y-6">
          <div className="glass-card p-6 rounded-3xl">
            <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
              <span className="w-1.5 h-6 bg-indigo-500 rounded-full"></span>
              ការកំណត់បទចម្រៀង
            </h2>
            <form onSubmit={handleGenerate} className="space-y-4">
              <div>
                <label className="block text-sm text-slate-400 mb-2">ប្រធានបទ (Theme)</label>
                <input
                  type="text"
                  placeholder="e.g. នឹកស្រុកកំណើត, ភ្នំពេញពេលរាត្រី..."
                  className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                  value={params.theme}
                  onChange={e => setParams({...params, theme: e.target.value})}
                  required
                />
              </div>

              <div>
                <label className="block text-sm text-slate-400 mb-2">ពាក្យចុងជួនដែលចង់បាន (Custom Rhymes) - ស្រេចចិត្ត</label>
                <input
                  type="text"
                  placeholder="e.g. មេឃ, ភ្នែក, ស្រែក..."
                  className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                  value={params.customRhymes || ''}
                  onChange={e => setParams({...params, customRhymes: e.target.value})}
                />
              </div>

              <div>
                <label className="block text-sm text-slate-400 mb-2">រយៈពេល (Duration)</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Short', 'Medium', 'Long'] as const).map(mode => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setParams({...params, durationMode: mode})}
                      className={`py-2 px-3 rounded-lg text-xs font-medium border transition-all ${
                        params.durationMode === mode 
                        ? 'bg-indigo-500/20 border-indigo-500 text-indigo-400' 
                        : 'bg-slate-800/50 border-slate-700 text-slate-500 hover:border-slate-600'
                      }`}
                    >
                      {mode === 'Short' ? 'ខ្លី' : mode === 'Medium' ? 'មធ្យម' : 'វែង'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-slate-400 mb-2">ចង្វាក់ (Genre)</label>
                  <select
                    className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-3 text-slate-200 focus:outline-none"
                    value={params.genre}
                    onChange={e => setParams({...params, genre: e.target.value})}
                  >
                    {['Pop', 'Rock', 'R&B', 'Hip-Hop', 'Rap', 'Country', 'Jazz', 'EDM', 'Classical', 'Khmer Traditional', 'Kantrum (កន្ត្រឹម)', 'Romvong (រាំវង់)', 'Saravan (សារាវ៉ាន់)', 'Lam Leav (ឡាំលាវ)', 'Chok Krapeus (ចូកកំពឹស)', 'Talateth (តាលុង)'].map(g => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm text-slate-400 mb-2">ឧបករណ៍ខ្មែរ (Instruments)</label>
                  <select
                    className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-3 text-slate-200 focus:outline-none"
                    value={params.khmerInstruments || 'None'}
                    onChange={e => setParams({...params, khmerInstruments: e.target.value})}
                  >
                    <option value="None">ទូទៅ (None)</option>
                    <option value="Roneat (Khmer Xylophone)">រនាត (Roneat)</option>
                    <option value="Tro (Khmer Fiddle)">ទ្រ (Tro)</option>
                    <option value="Khim (Hammered Dulcimer)">ឃឹម (Khim)</option>
                    <option value="Khloy (Bamboo Flute)">ខ្លុយ (Khloy)</option>
                    <option value="Dizi (Chinese Flute)">ខ្លុយចិន (Dizi)</option>
                    <option value="Chapei Dang Veng">ចាប៉ីដងវែង (Chapei)</option>
                    <option value="Pinpeat Ensemble">ភ្លេងពិណពាទ្យ (Pinpeat)</option>
                    <option value="Mohori Ensemble">ភ្លេងមហោរី (Mohori)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-slate-400 mb-2">ប្រភេទសម្លេង (Vocal)</label>
                  <select
                    className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-3 text-slate-200 focus:outline-none"
                    value={params.vocalType}
                    onChange={e => {
                      const newVocalType = e.target.value as 'Male' | 'Female' | 'Duet';
                      setParams({...params, vocalType: newVocalType});
                      // Auto-switch voice to a sensible default
                      if (newVocalType === 'Male') setSelectedVoice('Zephyr');
                      else if (newVocalType === 'Female') setSelectedVoice('Kore');
                      // If Duet, we might not change the selected voice here, or we can handle it later
                    }}
                  >
                    <option value="Male">ប្រុស (Male)</option>
                    <option value="Female">ស្រី (Female)</option>
                    <option value="Duet">ប្រុស និង ស្រី ឆ្លើយឆ្លង (Duet)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm text-slate-400 mb-2">ស្ទីលសម្លេង (Style)</label>
                  <button
                    type="button"
                    onClick={() => setIsStyleModalOpen(true)}
                    className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-3 text-slate-200 focus:outline-none hover:bg-slate-700/50 transition-colors flex justify-between items-center"
                  >
                    <span>បន្ថែម Style</span>
                    <span className="bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded text-xs">
                      {Object.values(verseStyles).reduce((acc: number, curr) => acc + (curr as import('./types').VerseStyleConfig).verseStyle.length + (curr as import('./types').VerseStyleConfig).singStyle.length + (curr as import('./types').VerseStyleConfig).instrumStyle.length, 0)}
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-slate-400 mb-2">អារម្មណ៍ (Mood)</label>
                  <select
                    className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-3 text-slate-200 focus:outline-none"
                    value={params.mood}
                    onChange={e => setParams({...params, mood: e.target.value})}
                  >
                    {['Happy', 'Sad', 'Melancholic', 'Energetic', 'Romantic', 'Chill'].map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm text-slate-400 mb-2">ភាសា (Language)</label>
                  <select
                    className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-3 text-slate-200 focus:outline-none"
                    value={params.language}
                    onChange={e => setParams({...params, language: e.target.value})}
                  >
                    <option value="Khmer">ភាសាខ្មែរ (Khmer)</option>
                    <option value="Khmer + English">Khmer + English (Mixed)</option>
                    <option value="Khmer + Chinese">Khmer + 中文 (Mixed)</option>
                    <option value="Khmer + Korean">Khmer + 한국어 (Mixed)</option>
                    <option value="Khmer + French">Khmer + Français (Mixed)</option>
                    <option value="Khmer + Japanese">Khmer + 日本語 (Mixed)</option>
                    <option value="Khmer + Vietnamese">Khmer + Tiếng Việt (Mixed)</option>
                    <option value="English">English</option>
                    <option value="Chinese">中文 (Chinese)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm text-slate-400 mb-2">ទម្រង់ច្រៀង (Performance)</label>
                <select
                  className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-3 text-slate-200 focus:outline-none"
                  value={params.performanceMode || 'Solo'}
                  onChange={e => setParams({...params, performanceMode: e.target.value as 'Solo' | 'Duet'})}
                >
                  <option value="Solo">ម្នាក់ឯង (Solo)</option>
                  <option value="Duet">ឆ្លើយឆ្លងគ្នា (Duet/Feat)</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={isGenerating}
                className={`w-full music-gradient text-white font-bold py-4 rounded-xl shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-2 ${isGenerating ? 'opacity-50 cursor-not-allowed' : 'hover:brightness-110'}`}
              >
                {isGenerating ? (
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    កំពុងបង្កើត...
                  </div>
                ) : (
                  <>
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                    ចាប់ផ្តើមនិពន្ធ
                  </>
                )}
              </button>
            </form>
          </div>

          <div className="glass-card p-6 rounded-3xl hidden lg:block">
            <h2 className="text-lg font-semibold mb-4 text-slate-300 flex items-center gap-2">
              <span className="w-1.5 h-6 bg-emerald-500 rounded-full"></span>
              ប្រវត្តិ (History)
            </h2>
            <div className="space-y-3 max-h-[250px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-slate-700">
              {history.length === 0 ? (
                <p className="text-sm text-slate-500 italic">មិនទាន់មានប្រវត្តិនៅឡើយទេ។</p>
              ) : (
                history.map(item => (
                  <button
                    key={item.id}
                    onClick={() => { stopAudio(); setCurrentSong(item); setSelectedTitleIndex(0); setTranslatedLyrics(null); setShowTranslation(false); }}
                    className="w-full text-left p-3 rounded-xl hover:bg-slate-700/30 transition-colors border border-transparent hover:border-slate-600 group"
                  >
                    <div className="text-sm font-medium text-slate-200 truncate group-hover:text-indigo-400">{item.titles[0]}</div>
                    <div className="text-[10px] text-slate-500 uppercase tracking-tighter">{item.durationMode} • {item.genre}</div>
                  </button>
                ))
              )}
            </div>
          </div>
        </section>

        <section className="lg:col-span-6">
          {isGenerating ? (
            <Loader message="កំពុងនិពន្ធទំនុកច្រៀងថ្មីជូនអ្នក..." />
          ) : currentSong ? (
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="glass-card p-8 rounded-[2rem]">
                
                {/* Title Selection Area - Limited to exactly 2 as requested */}
                <div className="mb-6">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">ជ្រើសរើសចំណងជើង</p>
                    {currentSong.language === 'Khmer' && (
                      <span className="text-[9px] bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-500/20 font-bold uppercase">Khmer Clear Voice On</span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    {currentSong.titles.slice(0, 2).map((title, idx) => (
                      <button
                        key={idx}
                        onClick={() => setSelectedTitleIndex(idx)}
                        className={`p-4 rounded-2xl border transition-all text-left relative overflow-hidden group ${
                          selectedTitleIndex === idx 
                          ? 'bg-indigo-500/10 border-indigo-500 text-indigo-400 shadow-lg shadow-indigo-500/5' 
                          : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center gap-3 relative z-10">
                          <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${selectedTitleIndex === idx ? 'border-indigo-500 bg-indigo-500' : 'border-slate-600'}`}>
                            {selectedTitleIndex === idx && <svg className="w-2.5 h-2.5 text-white" fill="currentColor" viewBox="0 0 24 24"><path d="M20.285 2l-11.285 11.567-5.286-5.011-3.714 3.716 9 8.728 15-15.285z"/></svg>}
                          </div>
                          <span className="font-bold text-sm md:text-base truncate">{idx === 0 ? "ចំណងជើងដើម: " : "ចំណងជើងបន្ថែម: "}{title}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10 pb-6 border-b border-white/5">
                  <div className="flex-1">
                    <h2 className="text-4xl font-black text-white mb-3 tracking-tight">{getActiveTitle()}</h2>
                    <div className="flex flex-wrap gap-2">
                      <span className="px-3 py-1 bg-indigo-500/10 text-indigo-400 text-[10px] font-bold rounded-full border border-indigo-500/20 uppercase tracking-wider">{currentSong.durationMode}</span>
                      <span className="px-3 py-1 bg-pink-500/10 text-pink-400 text-[10px] font-bold rounded-full border border-pink-500/20 uppercase tracking-wider">{currentSong.genre}</span>
                      <span className="px-3 py-1 bg-emerald-500/10 text-emerald-400 text-[10px] font-bold rounded-full border border-emerald-500/20 uppercase tracking-wider">{currentSong.mood}</span>
                    </div>
                  </div>
                  
                  <div className="flex flex-col gap-3 min-w-[200px]">
                    <div className="flex gap-2">
                      <select 
                        className="bg-slate-800 text-xs text-slate-300 border border-slate-700 rounded-lg px-2 py-1 flex-1 focus:outline-none"
                        value={selectedVoice}
                        onChange={(e) => { stopAudio(); setSelectedVoice(e.target.value); }}
                      >
                        {AVAILABLE_VOICES.map(v => (
                          <option key={v.id} value={v.id}>{v.name}</option>
                        ))}
                      </select>
                      <button
                        onClick={handlePlayAudio}
                        disabled={isSynthesizing}
                        className={`flex items-center justify-center w-12 h-12 rounded-xl transition-all ${isPlaying ? 'bg-red-500 shadow-red-500/20' : 'bg-indigo-500 shadow-indigo-500/20'} text-white shadow-xl hover:scale-105 active:scale-95`}
                      >
                        {isSynthesizing ? (
                          <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                        ) : isPlaying ? (
                          <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>
                        ) : (
                          <svg className="w-6 h-6 ml-1" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                        )}
                      </button>
                    </div>
                    
                    {currentSong.language === 'Khmer' && (
                      <p className="text-[9px] text-emerald-400 text-center font-bold">
                        {isPlaying ? "កំពុងចាក់សម្លេងច្បាស់ ១០០%..." : "✨ សំឡេងខ្មែរត្រូវបានបង្កើនគុណភាព"}
                      </p>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => copyToClipboard(`${getActiveTitle()}\n\n${currentSong.lyrics.map(l => `[${l.section}]\n${l.content}`).join('\n\n')}`)}
                        className="text-[10px] font-bold text-slate-500 hover:text-slate-300 uppercase tracking-widest flex items-center gap-2 justify-center py-2 border border-slate-800 rounded-lg hover:bg-slate-800/30 transition-colors"
                      >
                        Copy
                      </button>
                      <button
                        onClick={handleDownload}
                        className="text-[10px] font-bold text-indigo-400 hover:text-indigo-300 uppercase tracking-widest flex items-center gap-2 justify-center py-2 border border-indigo-500/10 rounded-lg hover:bg-indigo-500/5 transition-colors"
                      >
                        Save Text
                      </button>
                      <button
                        onClick={handleTranslate}
                        disabled={isTranslating}
                        className={`text-[10px] font-bold text-amber-400 hover:text-amber-300 uppercase tracking-widest flex items-center gap-2 justify-center py-2 border border-amber-500/10 rounded-lg hover:bg-amber-500/5 transition-colors ${showTranslation && translatedLyrics ? '' : 'col-span-2'}`}
                      >
                        {isTranslating ? (
                          <div className="w-3 h-3 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin"></div>
                        ) : showTranslation ? 'Hide Trans' : 'Translate'}
                      </button>
                      {showTranslation && translatedLyrics && (
                        <button
                          onClick={() => copyToClipboard(`${getActiveTitle()} (Translated)\n\n${translatedLyrics.map(l => `[${l.section}]\n${l.content}`).join('\n\n')}`)}
                          className="text-[10px] font-bold text-amber-500 hover:text-amber-300 uppercase tracking-widest flex items-center gap-2 justify-center py-2 border border-amber-800/50 rounded-lg hover:bg-amber-800/30 transition-colors"
                        >
                          Copy Trans
                        </button>
                      )}
                    </div>
                    {lastGeneratedAudio && (
                      <button
                        onClick={handleDownloadAudio}
                        className="w-full mt-2 text-[10px] font-bold text-emerald-400 hover:text-emerald-300 uppercase tracking-widest flex items-center gap-2 justify-center py-2 border border-emerald-500/10 rounded-lg hover:bg-emerald-500/5 transition-colors"
                      >
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                        </svg>
                        Download Audio
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-12">
                  {currentSong.lyrics.map((part, idx) => (
                    <div key={idx} className="group relative">
                      <div className="absolute -left-4 top-0 bottom-0 w-1 bg-gradient-to-b from-indigo-500/50 to-transparent rounded-full opacity-0 group-hover:opacity-100 transition-opacity"></div>
                      <h3 className="text-[10px] font-black text-indigo-500/60 uppercase tracking-[0.2em] mb-4 flex items-center gap-3">
                        {part.section}
                        <span className="h-px bg-white/5 flex-1"></span>
                      </h3>
                      <div className={`text-xl md:text-2xl text-slate-100 whitespace-pre-wrap leading-relaxed tracking-wide italic selection:bg-indigo-500/30 ${currentSong.language === 'Khmer' ? 'font-medium' : 'font-light'}`}>
                        {part.content}
                      </div>
                      {showTranslation && translatedLyrics && translatedLyrics[idx] && (
                        <div className="mt-4 text-lg md:text-xl text-amber-200/70 whitespace-pre-wrap leading-relaxed tracking-wide italic border-l-2 border-amber-500/30 pl-4">
                          {translatedLyrics[idx].content}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="mt-16 pt-8 border-t border-white/5 space-y-6">
                  <div className="p-6 bg-slate-900/50 rounded-2xl border border-slate-800/50">
                    <div className="flex items-center justify-between mb-4">
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-indigo-500"></div>
                        Music Style Prompt
                      </h4>
                      <button
                        onClick={() => copyToClipboard(currentSong.stylePrompt)}
                        className="text-[10px] text-indigo-400 hover:text-indigo-300 font-bold uppercase"
                      >
                        Copy
                      </button>
                    </div>
                    <code className="text-xs text-indigo-300/70 block break-words bg-indigo-500/5 p-4 rounded-xl border border-indigo-500/10 font-mono leading-relaxed">
                      {currentSong.stylePrompt}
                    </code>
                    <p className="text-[9px] text-slate-500 mt-3 italic">* optimized for AI tools (Suno/Udio)</p>
                  </div>

                  {currentSong.explanation && (
                    <div className="p-6 bg-slate-800/20 rounded-2xl border border-slate-700/30 border-dashed">
                      <h4 className="text-[10px] font-bold text-slate-500 mb-2 uppercase tracking-widest">Song Insight</h4>
                      <p className="text-slate-400 text-sm leading-relaxed italic">{currentSong.explanation}</p>
                    </div>
                  )}
                </div>

                <div className="mt-8 pt-8 border-t border-white/5">
                  {currentSong.explanation && (
                    <div className="p-6 bg-slate-800/20 rounded-2xl border border-slate-700/30 border-dashed">
                      <h4 className="text-[10px] font-bold text-slate-500 mb-2 uppercase tracking-widest">Song Insight</h4>
                      <p className="text-slate-400 text-sm leading-relaxed italic">{currentSong.explanation}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="h-[70vh] flex flex-col items-center justify-center text-center space-y-8">
              <div className="relative">
                <div className="absolute inset-0 music-gradient blur-3xl opacity-20 rounded-full animate-pulse"></div>
                <div className="relative w-32 h-32 music-gradient rounded-[3rem] flex items-center justify-center shadow-2xl rotate-3">
                  <svg className="w-16 h-16 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                  </svg>
                </div>
              </div>
              <div className="max-w-md">
                <h2 className="text-3xl font-black text-white mb-4 tracking-tight uppercase">ត្រៀមខ្លួននិពន្ធ?</h2>
                <p className="text-slate-500 leading-relaxed font-light">
                  ជ្រើសរើសប្រធានបទ និងអារម្មណ៍ដែលអ្នកចង់បាន។ LyricPro AI នឹងជួយនិពន្ធទំនុកច្រៀងខ្មែរយ៉ាងពិរោះ និងអាចចាក់សម្លេងឱ្យអ្នកស្តាប់បានច្បាស់ ១០០%។
                </p>
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-3 space-y-6">
          <div className="glass-card p-6 rounded-3xl">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <span className="w-1.5 h-6 bg-amber-500 rounded-full"></span>
              បង្កើតចំណងជើង (Title Generator)
            </h2>
            <form onSubmit={handleGenerateTitles} className="space-y-3 mb-4">
              <input
                type="text"
                placeholder="ប្រធានបទ (Theme/Meaning)..."
                className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-2 text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                value={titleTheme}
                onChange={e => setTitleTheme(e.target.value)}
                required
              />
              <div className="flex flex-col gap-2">
                <input
                  type="text"
                  placeholder="ពាក្យចុងជួន (Rhyme)..."
                  className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-2 text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                  value={titleRhyme}
                  onChange={e => setTitleRhyme(e.target.value)}
                />
                <select
                  className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-2 text-slate-200 focus:outline-none text-sm"
                  value={titleLanguage}
                  onChange={e => setTitleLanguage(e.target.value)}
                >
                  <option value="Khmer">Khmer</option>
                  <option value="English">English</option>
                  <option value="Chinese">Chinese</option>
                  <option value="Korean">Korean</option>
                  <option value="Japanese">Japanese</option>
                  <option value="Vietnamese">Viet</option>
                  <option value="French">French</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={isGeneratingTitles}
                className="w-full bg-amber-500/20 text-amber-400 border border-amber-500/50 px-4 py-2 rounded-xl font-bold hover:bg-amber-500/30 transition-colors flex items-center justify-center min-h-[40px]"
              >
                {isGeneratingTitles ? (
                  <div className="w-4 h-4 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin"></div>
                ) : 'បង្កើតចំណងជើង'}
              </button>
            </form>
            {generatedTitlesList.length > 0 && (
              <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-slate-700">
                {generatedTitlesList.map((t, i) => (
                  <div key={i} className="p-4 bg-slate-800/80 border border-slate-700 rounded-xl text-sm text-slate-300 flex justify-between items-start group hover:border-amber-500/30 transition-colors">
                    <div className="flex flex-col gap-2 w-full">
                      <div className="flex justify-between items-start w-full">
                        <span className="font-bold text-amber-400 text-lg leading-tight">{t.khmer}</span>
                        <button 
                          type="button"
                          onClick={() => copyToClipboard(titleLanguage !== 'Khmer' ? `${t.khmer}\n${t.translated}\n\nអត្ថន័យ: ${t.meaning}` : `${t.khmer}\n\nអត្ថន័យ: ${t.meaning}`)}
                          className="opacity-0 group-hover:opacity-100 text-slate-500 hover:text-amber-400 transition-opacity ml-4 shrink-0 mt-1"
                          title="Copy Title & Meaning"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"></path></svg>
                        </button>
                      </div>
                      {titleLanguage !== 'Khmer' && (
                        <span className="text-sm text-slate-400 italic font-medium">{t.translated}</span>
                      )}
                      <div className="mt-1 pt-2 border-t border-slate-700/50">
                        <span className="text-xs text-slate-500 block mb-1">អត្ថន័យ (Meaning):</span>
                        <p className="text-sm text-slate-300 leading-relaxed">{t.meaning}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-card p-6 rounded-3xl">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <span className="w-1.5 h-6 bg-pink-500 rounded-full"></span>
              Multi-Lang Subtitle & Audio Batch
            </h2>
            <form onSubmit={handleBatchProcess} className="space-y-3 mb-4">
              <div className="flex flex-col gap-2">
                <label className="block text-sm text-slate-400">ជ្រើសរើសឯកសារ (Subtitle/Audio/Video)</label>
                <input
                  type="file"
                  multiple
                  accept=".srt,.vtt,.txt,.mp3,.wav,.mp4,.mkv"
                  onChange={e => setBatchFiles(Array.from(e.target.files || []))}
                  className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-2 text-slate-200 focus:outline-none text-sm file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-pink-500/20 file:text-pink-400 hover:file:bg-pink-500/30"
                />
                
                <label className="block text-sm text-slate-400 mt-2">បកប្រែទៅជាភាសា (Font: Khmer Battombang)</label>
                <select
                  className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-2 text-slate-200 focus:outline-none text-sm"
                  value={batchLanguage}
                  onChange={e => setBatchLanguage(e.target.value)}
                >
                  <option value="Khmer">Khmer</option>
                  <option value="English">English</option>
                  <option value="Chinese">Chinese</option>
                  <option value="Thai">Thai</option>
                  <option value="Vietnamese">Vietnamese</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={isBatchProcessing || batchFiles.length === 0}
                className={`w-full bg-pink-500/20 text-pink-400 border border-pink-500/50 px-4 py-2 rounded-xl font-bold transition-colors flex items-center justify-center min-h-[40px] ${isBatchProcessing || batchFiles.length === 0 ? 'opacity-50 cursor-not-allowed' : 'hover:bg-pink-500/30'}`}
              >
                {isBatchProcessing ? (
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-pink-400/30 border-t-pink-400 rounded-full animate-spin"></div>
                    កំពុងដំណើរការ...
                  </div>
                ) : `បកប្រែឯកសារ (${batchFiles.length})`}
              </button>
            </form>

            {batchResults.length > 0 && (
              <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-slate-700">
                {batchResults.map((res, i) => (
                  <div key={i} className="p-4 bg-slate-800/80 border border-slate-700 rounded-xl text-sm text-slate-300 flex flex-col gap-3 group hover:border-pink-500/30 transition-colors">
                    <div className="flex justify-between items-center w-full">
                      <span className="font-bold text-pink-400 truncate pr-2">{res.name}</span>
                      <div className="flex gap-2 shrink-0">
                        <button 
                          type="button"
                          onClick={() => handleDownloadFile(res.name, res.content, 'srt')}
                          className="bg-pink-500 hover:bg-pink-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 shadow-lg shadow-pink-500/20"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                          ទាញយក .srt
                        </button>
                        <button 
                          type="button"
                          onClick={() => handleDownloadFile(res.name, res.content, 'rzlrc')}
                          className="bg-purple-500 hover:bg-purple-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 shadow-lg shadow-purple-500/20"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                          ទាញយក .rzlrc
                        </button>
                      </div>
                    </div>
                    <div className="bg-slate-900/50 p-3 rounded-lg max-h-32 overflow-y-auto font-khmer text-xs leading-relaxed">
                      <pre className="whitespace-pre-wrap font-khmer">{res.content}</pre>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Add Style Modal */}
      {isStyleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl">
            {/* Modal Header */}
            <div className="flex justify-between items-center p-6 border-b border-slate-800">
              <div>
                <h2 className="text-2xl font-bold text-white">Add Style</h2>
                <p className="text-slate-400 text-sm mt-1">ជ្រើសរើស Style តាម Vers 1-4 (អាចជ្រើសច្រើន)</p>
              </div>
              <button 
                onClick={() => setIsStyleModalOpen(false)}
                className="text-slate-400 hover:text-white transition-colors p-2"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex flex-1 overflow-hidden">
              {/* Left Sidebar */}
              <div className="w-1/3 border-r border-slate-800 p-4 overflow-y-auto space-y-2">
                {['Vers 1', 'Vers 2', 'Vers 3', 'Vers 4'].map(verse => (
                  <button
                    key={verse}
                    onClick={() => setSelectedVerse(verse)}
                    className={`w-full flex justify-between items-center p-4 rounded-xl border transition-all ${
                      selectedVerse === verse 
                        ? 'bg-amber-500/10 border-amber-500/50 text-amber-400' 
                        : 'bg-slate-800/50 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span className="font-bold">{verse}</span>
                    <span className="text-sm font-medium">{getStyleCount(verse)}</span>
                  </button>
                ))}
              </div>

              {/* Right Content */}
              <div className="w-2/3 p-6 overflow-y-auto space-y-8">
                {/* Verse Style */}
                <div>
                  <h3 className="text-slate-400 text-sm font-bold tracking-wider uppercase mb-4 flex items-center gap-2">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h7"></path></svg>
                    VERSE STYLE
                  </h3>
                  <div className="flex flex-wrap gap-3">
                    {VERSE_STYLE_OPTIONS.map(style => {
                      const isSelected = verseStyles[selectedVerse]?.verseStyle.includes(style);
                      return (
                        <button
                          key={style}
                          onClick={() => toggleStyle(selectedVerse, 'verseStyle', style)}
                          className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                            isSelected 
                              ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400' 
                              : 'bg-slate-800/50 border-slate-700 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {style}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sing Style */}
                <div>
                  <h3 className="text-slate-400 text-sm font-bold tracking-wider uppercase mb-4 flex items-center gap-2">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"></path></svg>
                    SING STYLE
                  </h3>
                  <div className="flex flex-wrap gap-3">
                    {SING_STYLE_OPTIONS.map(style => {
                      const isSelected = verseStyles[selectedVerse]?.singStyle.includes(style);
                      return (
                        <button
                          key={style}
                          onClick={() => toggleStyle(selectedVerse, 'singStyle', style)}
                          className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                            isSelected 
                              ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400' 
                              : 'bg-slate-800/50 border-slate-700 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {style}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Instrum Style */}
                <div>
                  <h3 className="text-slate-400 text-sm font-bold tracking-wider uppercase mb-4 flex items-center gap-2">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"></path></svg>
                    INSTRUM STYLE
                  </h3>
                  <div className="flex flex-wrap gap-3">
                    {INSTRUM_STYLE_OPTIONS.map(style => {
                      const isSelected = verseStyles[selectedVerse]?.instrumStyle.includes(style);
                      return (
                        <button
                          key={style}
                          onClick={() => toggleStyle(selectedVerse, 'instrumStyle', style)}
                          className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                            isSelected 
                              ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400' 
                              : 'bg-slate-800/50 border-slate-700 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {style}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex justify-end gap-4 p-6 border-t border-slate-800 bg-slate-900/50 rounded-b-2xl">
              <button
                onClick={() => setIsStyleModalOpen(false)}
                className="px-6 py-2.5 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 font-medium transition-colors"
              >
                បោះបង់
              </button>
              <button
                onClick={() => {
                  setParams({ ...params, verseStyles });
                  setIsStyleModalOpen(false);
                }}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold hover:brightness-110 transition-all flex items-center gap-2"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
                អនុវត្ត
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
