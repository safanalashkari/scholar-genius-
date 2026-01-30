import React, { useState } from 'react';
import { ScanEye, AlertTriangle, CheckCircle, Search, RefreshCw, AlertOctagon, Upload, FileText } from 'lucide-react';
import { checkPlagiarism } from '../services/geminiService';
import { trackEvent } from '../services/analyticsService';
import { PlagiarismResult } from '../types';

const PlagiarismChecker: React.FC = () => {
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [activeMode, setActiveMode] = useState<'text' | 'file'>('text');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PlagiarismResult | null>(null);

  const handleCheck = async () => {
    if (activeMode === 'text' && !text.trim()) return;
    if (activeMode === 'file' && !file) return;

    setLoading(true);
    setResult(null);

    try {
      const data = await checkPlagiarism(text, activeMode === 'file', file || undefined);
      setResult(data);
      trackEvent('PLAGIARISM_CHECK', `Score: ${data.score}`, { mode: activeMode });
    } catch (e) {
      console.error(e);
      alert("Analysis failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 90) return 'text-green-600 bg-green-50 border-green-200';
    if (score >= 70) return 'text-amber-600 bg-amber-50 border-amber-200';
    return 'text-red-600 bg-red-50 border-red-200';
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-fade-in">
      <div className="text-center mb-10">
        <h2 className="text-4xl font-serif font-bold text-royal-900 mb-2">Originality & Integrity Check</h2>
        <p className="text-slate-500">Detect potential plagiarism and AI-generated content patterns using Search Grounding.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Input Area */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-100 p-6">
             <div className="flex justify-between items-center mb-4">
                 <h3 className="font-bold text-royal-900 flex items-center gap-2">
                     <ScanEye className="w-5 h-5 text-royal-gold" />
                     Content Analysis
                 </h3>
                 <span className="text-xs font-medium text-slate-400">
                    {activeMode === 'text' ? `${text.length} chars` : file ? file.name : 'No file selected'}
                 </span>
             </div>

             <div className="flex gap-4 mb-4">
                <button 
                  onClick={() => setActiveMode('text')} 
                  className={`flex-1 py-2 text-sm font-bold rounded-lg transition border ${activeMode === 'text' ? 'bg-royal-50 border-royal-200 text-royal-900' : 'bg-white border-transparent text-slate-400 hover:bg-slate-50'}`}
                >
                  Paste Text
                </button>
                <button 
                  onClick={() => setActiveMode('file')} 
                  className={`flex-1 py-2 text-sm font-bold rounded-lg transition border ${activeMode === 'file' ? 'bg-royal-50 border-royal-200 text-royal-900' : 'bg-white border-transparent text-slate-400 hover:bg-slate-50'}`}
                >
                  Upload File
                </button>
             </div>

             {activeMode === 'text' ? (
                 <textarea 
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Paste your abstract, essay, or research paper content here to check for originality..."
                    className="w-full h-80 p-4 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-royal-gold resize-none font-serif leading-relaxed"
                 />
             ) : (
                 <div className="h-80 border-2 border-dashed border-slate-300 rounded-xl flex flex-col items-center justify-center p-8 text-center hover:bg-slate-50 transition">
                     {file ? (
                        <div className="flex flex-col items-center">
                            <FileText className="w-16 h-16 text-royal-900 mb-4" />
                            <p className="font-bold text-lg text-royal-900">{file.name}</p>
                            <p className="text-sm text-slate-500 mb-4">{(file.size / 1024).toFixed(1)} KB</p>
                            <button onClick={() => setFile(null)} className="text-xs text-red-500 hover:underline">Remove</button>
                        </div>
                     ) : (
                        <label className="cursor-pointer flex flex-col items-center w-full h-full justify-center">
                            <Upload className="w-12 h-12 text-slate-300 mb-4" />
                            <p className="font-bold text-slate-600">Click to Upload Document</p>
                            <p className="text-xs text-slate-400 mt-1">PDF or TXT supported</p>
                            <input type="file" accept=".pdf,.txt" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
                        </label>
                     )}
                 </div>
             )}

             <div className="mt-4 flex justify-end">
                <button 
                  onClick={handleCheck}
                  disabled={loading || (activeMode === 'text' ? !text : !file)}
                  className="px-8 py-3 bg-royal-900 text-white rounded-xl font-bold shadow-lg hover:shadow-royal-900/25 transition flex items-center gap-2 disabled:opacity-50"
                >
                   {loading ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Search className="w-5 h-5" />}
                   {loading ? 'Scanning Web...' : 'Check Originality'}
                </button>
             </div>
          </div>
        </div>

        {/* Results Area */}
        <div className="space-y-6">
           {!result && !loading && (
             <div className="h-full bg-white rounded-2xl shadow-xl border border-slate-100 p-8 flex flex-col items-center justify-center text-center">
                 <AlertOctagon className="w-16 h-16 text-slate-200 mb-4" />
                 <p className="font-bold text-slate-400">Ready to Scan</p>
                 <p className="text-xs text-slate-400 mt-2">Paste text or upload to begin.</p>
             </div>
           )}

           {loading && (
             <div className="h-full bg-white rounded-2xl shadow-xl border border-slate-100 p-8 flex flex-col items-center justify-center text-center">
                 <RefreshCw className="w-16 h-16 text-royal-gold animate-spin mb-4" />
                 <p className="font-bold text-royal-900">Scanning Billions of Sources...</p>
                 <p className="text-xs text-slate-500 mt-2">Analyzing syntax patterns & web matches</p>
             </div>
           )}

           {result && (
             <>
               {/* Score Card */}
               <div className={`rounded-2xl shadow-xl border p-6 text-center ${getScoreColor(result.score)}`}>
                   <p className="text-sm font-bold uppercase tracking-widest mb-2">Originality Score</p>
                   <div className="text-6xl font-serif font-bold mb-2">{result.score}%</div>
                   <div className="flex items-center justify-center gap-2 font-medium">
                       {result.score > 80 ? <CheckCircle className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                       {result.score > 80 ? "High Originality" : result.score > 50 ? "Moderate Concerns" : "Significant Matches Found"}
                   </div>
               </div>

               {/* Analysis Details */}
               <div className="bg-white rounded-2xl shadow-xl border border-slate-100 p-6">
                   <h4 className="font-bold text-royal-900 mb-4 border-b border-slate-100 pb-2">AI Assessment</h4>
                   <p className="text-sm text-slate-600 leading-relaxed mb-6">{result.analysis}</p>
                   
                   <h4 className="font-bold text-royal-900 mb-4 border-b border-slate-100 pb-2">Potential Matches</h4>
                   {result.matches.length === 0 ? (
                       <p className="text-sm text-green-600 italic">No direct web matches found.</p>
                   ) : (
                       <div className="space-y-3">
                           {result.matches.map((m, i) => (
                               <div key={i} className="bg-red-50 border border-red-100 p-3 rounded-lg text-xs">
                                   <p className="font-bold text-red-800 mb-1">Source: {m.source}</p>
                                   <p className="text-slate-600 italic">"{m.segment.substring(0, 80)}..."</p>
                               </div>
                           ))}
                       </div>
                   )}
               </div>
             </>
           )}
        </div>
      </div>
    </div>
  );
};

export default PlagiarismChecker;