

import React, { useState, useEffect } from 'react';
import { FileText, AlignLeft, List, Target, Layers, Upload, Download, RefreshCw, Wand2, Book, Sparkles, Copy, Check, X, File as FileIcon, Save } from 'lucide-react';
import { SummaryConfig, SavedSummary } from '../types';
import { summarizeDocument } from '../services/geminiService';
import { trackEvent } from '../services/analyticsService';
import { saveSummary } from '../services/storageService';

type SummaryType = 'Brief' | 'Detailed' | 'Methodology' | 'Findings' | 'KeyPoints' | 'References' | 'FullAnalysis';

interface SummarizerProps {
  initialSummary?: SavedSummary | null;
}

const Summarizer: React.FC<SummarizerProps> = ({ initialSummary }) => {
  // Document Context State
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState<string>('');
  const [mode, setMode] = useState<'upload' | 'paste' | 'active'>('upload');
  const [currentId, setCurrentId] = useState<string | null>(null);

  // Analysis State
  const [activeTab, setActiveTab] = useState<SummaryType>('Brief');
  const [analyses, setAnalyses] = useState<Record<string, string>>({});
  const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Restore State on Load
  useEffect(() => {
    if (initialSummary) {
      setMode('active');
      setCurrentId(initialSummary.id);
      setAnalyses(initialSummary.analyses);
      if (initialSummary.originalText) {
        setText(initialSummary.originalText);
      }
      if (initialSummary.fileData) {
        // Convert stored Blob back to File for display purposes
        const reconstructedFile = new File([initialSummary.fileData.data], initialSummary.fileData.name, { type: initialSummary.fileData.type });
        setFile(reconstructedFile);
      }
      setActiveTab('Brief'); // Default to Brief
    }
  }, [initialSummary]);

  // Tabs Configuration
  const tabs: { id: SummaryType; label: string; icon: any; desc: string }[] = [
    { id: 'Brief', label: 'Brief Summary', icon: AlignLeft, desc: "A concise executive overview of the core problem and solution." },
    { id: 'Detailed', label: 'Detailed Report', icon: FileText, desc: "Comprehensive breakdown with Context, Methodology, Results, and Conclusion." },
    { id: 'Findings', label: 'Key Findings', icon: Target, desc: "Extraction of quantitative results, metrics, and key data points." },
    { id: 'Methodology', label: 'Methodology', icon: Layers, desc: "Technical analysis of the system design, algorithms, and models." },
    { id: 'KeyPoints', label: 'Key Points', icon: List, desc: "7-10 critical takeaways in bullet points." },
    { id: 'References', label: 'References', icon: Book, desc: "List of citations and bibliography found in the text." },
    { id: 'FullAnalysis', label: 'Peer Review', icon: Sparkles, desc: "Critical assessment of strengths, weaknesses, and contribution." },
  ];

  const persistWork = async (newAnalyses: Record<string, string>) => {
     // Auto-save work
     try {
       setIsSaving(true);
       const title = file ? file.name : (text ? `Text Analysis: ${text.substring(0, 20)}...` : 'Untitled Summary');
       
       let fileData = undefined;
       if (file) {
          // IndexedDB can store Blobs
          fileData = { name: file.name, type: file.type, data: file };
       }

       const saved = await saveSummary(
         title, 
         newAnalyses, 
         fileData, 
         text || undefined, 
         currentId || undefined
       );
       setCurrentId(saved.id);
     } catch (e) {
       console.error("Auto-save failed", e);
     } finally {
       setIsSaving(false);
     }
  };

  const generateAnalysis = async (type: SummaryType, fileOverride?: File | null, textOverride?: string) => {
    setLoadingStates(prev => ({ ...prev, [type]: true }));
    
    const effectiveFile = fileOverride !== undefined ? fileOverride : file;
    const effectiveText = textOverride !== undefined ? textOverride : text;

    try {
      const config: SummaryConfig = {
        type: type,
        text: effectiveFile ? undefined : effectiveText,
        file: effectiveFile || undefined
      };
      
      const result = await summarizeDocument(config);
      
      const updatedAnalyses = { ...analyses, [type]: result };
      setAnalyses(updatedAnalyses);
      
      // Track Success
      trackEvent('SUMMARY', `${type} analysis generated`, { summaryType: type });
      
      // Auto-save
      await persistWork(updatedAnalyses);

    } catch (e) {
      console.error(e);
      setAnalyses(prev => ({ ...prev, [type]: "Error: Could not generate analysis. Please try again." }));
    } finally {
      setLoadingStates(prev => ({ ...prev, [type]: false }));
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      const uploadedFile = e.target.files[0];
      setFile(uploadedFile);
      setText('');
      setMode('active');
      setAnalyses({}); 
      setCurrentId(null); // New file = new ID
      setActiveTab('Brief');
      generateAnalysis('Brief', uploadedFile, '');
    }
  };

  const handleTextSubmit = () => {
    if (text.trim()) {
      setFile(null);
      setMode('active');
      setAnalyses({}); 
      setCurrentId(null);
      setActiveTab('Brief');
      generateAnalysis('Brief', null, text);
    }
  };

  const clearDocument = () => {
    setFile(null);
    setText('');
    setMode('upload');
    setAnalyses({});
    setCurrentId(null);
  };

  const handleCopy = () => {
    const content = analyses[activeTab];
    if (content) {
      navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const downloadAnalysis = (format: 'doc' | 'pdf') => {
    const content = analyses[activeTab];
    if (!content) return;

    if (format === 'pdf') {
       const printWindow = window.open('', '_blank');
       if (printWindow) {
         printWindow.document.write(`
           <html>
             <head>
               <title>${activeTab} Analysis</title>
               <style>
                 body { font-family: 'Times New Roman', serif; padding: 40px; line-height: 1.6; max-width: 800px; margin: 0 auto; }
                 h2 { border-bottom: 1px solid #ccc; padding-bottom: 10px; }
                 p { margin-bottom: 15px; text-align: justify; }
                 li { margin-bottom: 8px; }
               </style>
             </head>
             <body>
               <h1>${activeTab} Analysis</h1>
               <p><strong>Source:</strong> ${file ? file.name : 'Pasted Text'}</p>
               <hr/>
               ${content.replace(/\n/g, '<br>').replace(/\*\*(.*?)\*\*/g, '<b>$1</b>')}
             </body>
           </html>
         `);
         printWindow.document.close();
         setTimeout(() => printWindow.print(), 500);
       }
       return;
    }
    
    const element = document.createElement("a");
    const header = `Analysis Type: ${activeTab}\nSource: ${file ? file.name : 'Text Input'}\n\n-------------------\n\n`;
    const blob = new Blob([header + content], {type: 'text/plain'});
    element.href = URL.createObjectURL(blob);
    element.download = `analysis-${activeTab}.txt`;
    document.body.appendChild(element);
    element.click();
  };

  // Helper to parse bold text within strings
  const parseBold = (text: string) => {
    const parts = text.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, index) => {
        if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={index} className="font-bold text-royal-900 bg-yellow-50/50">{part.slice(2, -2)}</strong>;
        }
        return part;
    });
  };

  const renderMarkdown = (text: string) => {
    if (!text) return null;
    return text.split('\n').map((line, i) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('## ')) return <h2 key={i} className="text-xl font-bold text-royal-800 mt-8 mb-4 border-b border-royal-100 pb-2">{parseBold(trimmed.replace('## ', ''))}</h2>;
        if (trimmed.startsWith('### ')) return <h3 key={i} className="text-lg font-bold text-royal-800 mt-6 mb-3">{parseBold(trimmed.replace('### ', ''))}</h3>;
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
            return (
                <div key={i} className="flex gap-3 mb-3 ml-2">
                    <span className="text-royal-gold mt-2 w-1.5 h-1.5 rounded-full bg-royal-gold shrink-0 block"></span>
                    <span className="text-slate-700 leading-relaxed">{parseBold(trimmed.replace(/^[-*] /, ''))}</span>
                </div>
            );
        }
        if (trimmed === '') return <div key={i} className="h-2" />;
        const pClass = activeTab === 'Brief' 
            ? "mb-6 text-slate-800 leading-relaxed text-lg font-serif border-l-4 border-royal-200 pl-6 py-2 italic bg-slate-50 rounded-r-lg" 
            : "mb-4 text-slate-700 leading-relaxed text-justify";
        return <p key={i} className={pClass}>{parseBold(line)}</p>;
    });
  };

  return (
    <div className="max-w-6xl mx-auto min-h-[calc(100vh-8rem)] flex flex-col">
      <div className="mb-8 flex justify-between items-end">
        <div>
           <h2 className="text-3xl font-serif font-bold text-royal-900">Journal Analysis Dashboard</h2>
           <p className="text-slate-500">Upload once, then generate multi-perspective insights.</p>
        </div>
        {currentId && (
            <div className="text-xs text-emerald-600 font-bold bg-emerald-50 px-3 py-1 rounded-full flex items-center gap-1">
                {isSaving ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                {isSaving ? 'Saving...' : 'Saved to Database'}
            </div>
        )}
      </div>

      {/* 1. DOCUMENT CONTEXT HEADER */}
      {mode === 'active' ? (
        <div className="bg-royal-900 text-white p-4 rounded-xl shadow-lg mb-6 flex justify-between items-center animate-fade-in">
          <div className="flex items-center gap-4">
             <div className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center">
                {file ? <FileIcon className="w-5 h-5 text-royal-gold" /> : <AlignLeft className="w-5 h-5 text-royal-gold" />}
             </div>
             <div>
                <p className="text-xs text-royal-gold font-bold uppercase tracking-wider">Active Document</p>
                <p className="font-medium truncate max-w-md">{file ? file.name : (text.substring(0, 50) + '...')}</p>
             </div>
          </div>
          <button 
            onClick={clearDocument}
            className="px-4 py-2 bg-white/10 hover:bg-white/20 rounded-lg text-sm font-medium transition flex items-center gap-2"
          >
            <X className="w-4 h-4" /> Change File
          </button>
        </div>
      ) : (
        /* 1b. UPLOAD AREA */
        <div className="bg-white rounded-2xl shadow-xl border border-slate-100 p-8 mb-8 animate-fade-in">
           <div className="flex gap-4 mb-6">
              <button onClick={() => setMode('upload')} className={`flex-1 py-3 font-bold rounded-lg border transition ${mode === 'upload' ? 'bg-royal-50 border-royal-200 text-royal-900' : 'border-transparent text-slate-400'}`}>Upload File</button>
              <button onClick={() => setMode('paste')} className={`flex-1 py-3 font-bold rounded-lg border transition ${mode === 'paste' ? 'bg-royal-50 border-royal-200 text-royal-900' : 'border-transparent text-slate-400'}`}>Paste Text</button>
           </div>
           
           {mode === 'upload' ? (
             <label className="border-2 border-dashed border-slate-300 rounded-xl h-48 flex flex-col items-center justify-center cursor-pointer hover:border-royal-gold hover:bg-royal-50/30 transition group">
                <div className="w-14 h-14 bg-slate-100 rounded-full flex items-center justify-center mb-4 group-hover:bg-white group-hover:shadow-md transition">
                   <Upload className="w-6 h-6 text-slate-400 group-hover:text-royal-900" />
                </div>
                <p className="text-lg font-bold text-slate-700">Click to Upload Journal PDF</p>
                <p className="text-sm text-slate-400 mt-1">Accepts PDF, TXT</p>
                <input type="file" className="hidden" accept=".pdf,.txt" onChange={handleFileUpload} />
             </label>
           ) : (
             <div className="space-y-4">
                <textarea 
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  className="w-full h-48 p-4 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-royal-gold outline-none resize-none"
                  placeholder="Paste the abstract or full text of the paper here..."
                />
                <button 
                  onClick={handleTextSubmit}
                  disabled={!text.trim()}
                  className="w-full py-3 bg-royal-900 text-white rounded-lg font-bold hover:bg-royal-800 disabled:opacity-50"
                >
                  Analyze Text
                </button>
             </div>
           )}
        </div>
      )}

      {/* 2. DASHBOARD CONTENT (Only Visible when Active) */}
      {mode === 'active' && (
        <div className="flex flex-col lg:flex-row gap-6 flex-1">
           {/* Navigation Sidebar */}
           <div className="lg:w-64 shrink-0 space-y-2">
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3 px-2">Analysis Modules</p>
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center justify-between p-3 rounded-xl text-left transition-all ${
                    activeTab === tab.id 
                      ? 'bg-royal-900 text-white shadow-lg shadow-royal-900/20' 
                      : 'bg-white text-slate-600 hover:bg-slate-50 border border-transparent hover:border-slate-200'
                  }`}
                >
                   <div className="flex items-center gap-3">
                      <tab.icon className={`w-4 h-4 ${activeTab === tab.id ? 'text-royal-gold' : 'text-slate-400'}`} />
                      <span className="font-medium text-sm">{tab.label}</span>
                   </div>
                   {analyses[tab.id] && <div className="w-2 h-2 rounded-full bg-green-400 shadow-[0_0_8px_rgba(74,222,128,0.5)]" />}
                </button>
              ))}
           </div>

           {/* Content Area */}
           <div className="flex-1 bg-white rounded-2xl shadow-xl border border-slate-100 flex flex-col min-h-[500px]">
              {/* Toolbar */}
              <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50 rounded-t-2xl">
                 <div className="flex items-center gap-2">
                    {React.createElement(tabs.find(t => t.id === activeTab)?.icon || FileText, { className: "w-5 h-5 text-royal-900" })}
                    <h3 className="font-serif font-bold text-royal-900 text-lg">{tabs.find(t => t.id === activeTab)?.label}</h3>
                 </div>
                 
                 {analyses[activeTab] && (
                   <div className="flex gap-2">
                      <button onClick={handleCopy} className="p-2 hover:bg-slate-200 rounded-lg text-slate-600 transition" title="Copy Text">
                         {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                      </button>
                      <div className="w-px h-8 bg-slate-300 mx-1" />
                      <button onClick={() => downloadAnalysis('doc')} className="flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold hover:bg-slate-50 transition">
                         DOC
                      </button>
                      <button onClick={() => downloadAnalysis('pdf')} className="flex items-center gap-1 px-3 py-1.5 bg-royal-900 text-white rounded-lg text-xs font-bold hover:bg-royal-800 transition">
                         PDF
                      </button>
                   </div>
                 )}
              </div>

              {/* Main Display */}
              <div className="flex-1 p-8 relative">
                 {loadingStates[activeTab] ? (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/80 z-10 rounded-b-2xl">
                       <RefreshCw className="w-8 h-8 text-royal-gold animate-spin mb-4" />
                       <p className="text-royal-900 font-bold animate-pulse">Generating {activeTab} Analysis...</p>
                       <p className="text-slate-500 text-sm mt-2">Consulting with AI models</p>
                    </div>
                 ) : analyses[activeTab] ? (
                    <div className="prose prose-slate max-w-none animate-fade-in">
                       {renderMarkdown(analyses[activeTab])}
                    </div>
                 ) : (
                    <div className="h-full flex flex-col items-center justify-center text-center p-8">
                       <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-6">
                          <Wand2 className="w-8 h-8 text-royal-gold" />
                       </div>
                       <h4 className="text-xl font-bold text-royal-900 mb-2">Ready to Generate</h4>
                       <p className="text-slate-500 max-w-md mb-8">{tabs.find(t => t.id === activeTab)?.desc}</p>
                       <button 
                         onClick={() => generateAnalysis(activeTab)}
                         className="px-8 py-3 bg-royal-900 text-white rounded-xl font-bold shadow-lg hover:shadow-royal-900/25 hover:-translate-y-1 transition-all flex items-center gap-2 group"
                       >
                          <Sparkles className="w-4 h-4 text-royal-gold group-hover:rotate-12 transition-transform" />
                          Generate {activeTab}
                       </button>
                    </div>
                 )}
              </div>
           </div>
        </div>
      )}
    </div>
  );
};

export default Summarizer;