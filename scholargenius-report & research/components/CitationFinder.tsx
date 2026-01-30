

import React, { useState, useEffect } from 'react';
import { Search, Link as LinkIcon, ExternalLink, RefreshCw, Save } from 'lucide-react';
import { findCitations } from '../services/geminiService';
import { trackEvent } from '../services/analyticsService';
import { saveCitationSearch } from '../services/storageService';
import { SavedCitation } from '../types';

interface CitationFinderProps {
  initialSearch?: SavedCitation | null;
}

const CitationFinder: React.FC<CitationFinderProps> = ({ initialSearch }) => {
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<{text: string, chunks: any[]} | null>(null);
  const [activeMode, setActiveMode] = useState<'text' | 'file'>('text');
  const [savedId, setSavedId] = useState<string | null>(null);

  useEffect(() => {
    if (initialSearch) {
       setActiveMode(initialSearch.mode);
       setResults(initialSearch.results);
       setText(initialSearch.query); // Only works well if text mode, but sufficient for context
       setSavedId(initialSearch.id);
    }
  }, [initialSearch]);

  const handleSearch = async () => {
    if (activeMode === 'text' && !text) return;
    if (activeMode === 'file' && !file) return;

    setLoading(true);
    setResults(null);
    setSavedId(null);

    try {
      const data = await findCitations(text, activeMode === 'file', file || undefined);
      setResults(data);
      
      // Auto-save
      const queryPreview = activeMode === 'file' ? (file?.name || 'Document') : text;
      const saved = await saveCitationSearch(queryPreview, data, activeMode);
      setSavedId(saved.id);

      // Analytics
      trackEvent('CITATION', 'Citation search completed', { mode: activeMode, resultsCount: data.chunks.length });

    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="text-center mb-10">
        <h2 className="text-3xl font-serif font-bold text-royal-900">Intelligent Citation Finder</h2>
        <p className="text-slate-500">Verify claims and find authoritative sources using AI-powered search.</p>
      </div>

      <div className="bg-white rounded-2xl shadow-xl border border-slate-100 p-8 mb-8">
        <div className="flex gap-4 mb-6">
            <button 
              onClick={() => setActiveMode('text')} 
              className={`flex-1 py-2 rounded-lg font-medium transition ${activeMode === 'text' ? 'bg-royal-gold text-royal-900' : 'bg-slate-100 text-slate-500'}`}
            >
              Paste Paragraph
            </button>
            <button 
              onClick={() => setActiveMode('file')} 
              className={`flex-1 py-2 rounded-lg font-medium transition ${activeMode === 'file' ? 'bg-royal-gold text-royal-900' : 'bg-slate-100 text-slate-500'}`}
            >
              Upload Document
            </button>
        </div>

        {activeMode === 'text' ? (
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste a paragraph here. We will analyze the claims and find the original sources..."
            className="w-full h-40 p-4 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-royal-gold resize-none mb-6"
          />
        ) : (
          <div className="border-2 border-dashed border-slate-300 rounded-xl p-8 mb-6 text-center">
             <input 
                type="file" 
                accept=".pdf,.txt"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-royal-gold file:text-royal-900 hover:file:bg-amber-400"
              />
          </div>
        )}

        <button
          onClick={handleSearch}
          disabled={loading}
          className="w-full py-3 bg-royal-900 text-white rounded-lg font-bold shadow-md hover:bg-royal-800 transition flex items-center justify-center gap-2"
        >
          {loading ? <RefreshCw className="animate-spin w-5 h-5" /> : <Search className="w-5 h-5" />}
          Find Citations
        </button>
      </div>

      {results && (
        <div className="bg-white rounded-2xl shadow-xl border border-slate-100 p-8">
          <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-royal-900 flex items-center gap-2">
                <LinkIcon className="w-5 h-5 text-royal-gold" />
                Sources Found
              </h3>
              {savedId && <span className="text-xs text-emerald-600 bg-emerald-50 px-2 py-1 rounded flex items-center gap-1"><Save className="w-3 h-3"/> Saved</span>}
          </div>
          
          <div className="prose prose-sm prose-slate max-w-none mb-8 bg-slate-50 p-6 rounded-xl border border-slate-100">
             <p className="text-royal-900 font-serif whitespace-pre-line">{results.text}</p>
          </div>

          <div className="space-y-4">
            {results.chunks.map((chunk, idx) => {
              // Access the 'web' object inside the chunk
              const webSource = chunk.web;
              if (!webSource) return null;
              
              return (
                <div key={idx} className="flex items-start gap-4 p-4 border border-slate-200 rounded-lg hover:border-royal-gold transition hover:shadow-md bg-white">
                  <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center flex-shrink-0 font-bold text-royal-900">
                    {idx + 1}
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <h4 className="font-bold text-royal-900 truncate">{webSource.title || "Source URL"}</h4>
                    <a 
                      href={webSource.uri} 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      className="text-amber-600 hover:underline text-sm flex items-center gap-1 mt-1 break-all"
                    >
                      {webSource.uri}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              );
            })}
             {results.chunks.length === 0 && (
                <p className="text-slate-500 italic">No specific web grounding links returned by the model for this query, but check the analysis above.</p>
             )}
          </div>
        </div>
      )}
    </div>
  );
};

export default CitationFinder;