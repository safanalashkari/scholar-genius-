import React, { useState, useEffect } from 'react';
import { Send, Download, Image as ImageIcon, Wand2, RefreshCw, Upload, Plus, FileText, X, Settings, Printer, ChevronDown, Sparkles, PanelRightClose, PanelRightOpen, MessageSquare, Edit2, CheckCircle, Save, Trash2, StopCircle, Lock, Unlock, List, FolderOpen, Clock, Zap } from 'lucide-react';
import { ReportConfig, ReportSection, SavedReport } from '../types';
import { generateReportOutline, generateSectionContent, generateReportImage, chatAndEditReport, regenerateSection, analyzeImageContent } from '../services/geminiService';
import { trackEvent } from '../services/analyticsService';
import { saveReport, getReports, deleteReport } from '../services/storageService';

interface ReportGeneratorProps {
    initialReport?: SavedReport | null;
}

const ReportGenerator: React.FC<ReportGeneratorProps> = ({ initialReport }) => {
  // State: Workflow
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState('');
  const [showSavedList, setShowSavedList] = useState(false);
  const [savedReports, setSavedReports] = useState<SavedReport[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  // State: Data
  const [currentReportId, setCurrentReportId] = useState<string | null>(null);
  const [topic, setTopic] = useState('');
  const [config, setConfig] = useState<ReportConfig>({
    title: '',
    author: '',
    institution: '',
    format: 'IEEE',
    tone: 'Academic',
    includeImages: true,
    pageRange: '20-40',
    referenceImages: [],
    description: '',
  });
  
  const [imageAnalyses, setImageAnalyses] = useState<string[]>([]);
  
  // NEW: Section-based state management
  const [sections, setSections] = useState<ReportSection[]>([]);
  const [coverImage, setCoverImage] = useState<string>('');
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  // Track image loading state per section
  const [regeneratingImageId, setRegeneratingImageId] = useState<string | null>(null);

  // State: Chat & UI
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'model'; text: string }[]>([]);
  const [isChatOpen, setIsChatOpen] = useState(true);
  const [showAiActions, setShowAiActions] = useState(false);
  const [chatProcessing, setChatProcessing] = useState(false);
  
  // State: Export
  const [viewFormat, setViewFormat] = useState<'IEEE' | 'APA' | 'Modern' | 'Classic'>('IEEE');
  const [showPdfOptions, setShowPdfOptions] = useState(false);
  const [pdfSettings, setPdfSettings] = useState({ size: 'A4', orientation: 'portrait', margin: '15mm' });

  // Handle Initial Report Loading from Dashboard
  useEffect(() => {
      if (initialReport) {
          loadSavedReport(initialReport);
      }
  }, [initialReport]);

  // Effects
  useEffect(() => {
    if (step === 2) setViewFormat(config.format);
  }, [step, config.format]);

  useEffect(() => {
    if (showSavedList) {
        const fetchReports = async () => {
          const reports = await getReports();
          setSavedReports(reports);
        };
        fetchReports();
    }
  }, [showSavedList]);

  // Inject print styles
  useEffect(() => {
    const styleId = 'print-style';
    let style = document.getElementById(styleId) as HTMLStyleElement;
    if (!style) {
      style = document.createElement('style');
      style.id = styleId;
      document.head.appendChild(style);
    }
    style.innerHTML = `
      @media print {
        @page {
          size: ${pdfSettings.size} ${pdfSettings.orientation};
          margin: ${pdfSettings.margin};
        }
        
        /* RESET APP SHELL FOR PRINT: Hide everything by default */
        body {
          visibility: hidden;
          background: white;
          height: auto;
          width: 100%;
          overflow: visible;
        }
        
        /* Promotes the report container to be the only visible element */
        #printable-report {
          visibility: visible;
          position: absolute;
          left: 0;
          top: 0;
          width: 100%;
          margin: 0;
          padding: 0;
          background: white;
          box-shadow: none;
          max-width: none;
          overflow: visible;
        }
        
        /* Ensure children of the report are visible */
        #printable-report * {
          visibility: visible;
        }

        /* HIDE UI ELEMENTS explicitly */
        .print-hidden, button, .toolbar-ui, .no-print {
          display: none !important;
        }

        /* TYPOGRAPHY & LAYOUT */
        h1, h2, h3 { 
          page-break-after: avoid; 
          break-after: avoid; 
          color: black;
        }
        
        p {
          orphans: 3;
          widows: 3;
          color: black;
        }
        
        a {
          text-decoration: none;
          color: black;
        }

        img {
          max-width: 100%;
          break-inside: avoid;
          page-break-inside: avoid;
        }

        /* PAGE BREAKS */
        .break-after-page { page-break-after: always; }
        
        /* COVER PAGE SPECIFICS - Force full height centering */
        .cover-page {
          min-height: 95vh !important;
          height: 95vh !important;
          display: flex !important;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          text-align: center;
          page-break-after: always;
        }

        /* FOOTER SIMULATION (Chrome/Edge support fixed positioning in print) */
        .report-footer {
          display: block !important;
          position: fixed;
          bottom: 0;
          left: 0;
          right: 0;
          text-align: center;
          font-size: 8pt;
          color: #888;
          padding: 8px;
          border-top: 1px solid #eee;
          background: white;
          z-index: 1000;
        }
        
        /* Adjust main content padding to not overlap footer */
        .report-body {
           padding-bottom: 30px;
        }
      }
    `;
  }, [pdfSettings]);

  // Helper to handle multiple file uploads
  const handleReferenceImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      Array.from(e.target.files).forEach((file: File) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          setConfig(prev => ({
            ...prev,
            referenceImages: [...prev.referenceImages, reader.result as string]
          }));
        };
        reader.readAsDataURL(file);
      });
    }
  };

  const removeReferenceImage = (index: number) => {
    setConfig(prev => ({
      ...prev,
      referenceImages: prev.referenceImages.filter((_, i) => i !== index)
    }));
  };

  // --- Backend / Storage Handlers ---

  const handleSaveReport = async () => {
      if (!topic || sections.length === 0) return;
      setIsSaving(true);
      try {
        const saved = await saveReport(topic, config, sections, coverImage, imageAnalyses, currentReportId || undefined);
        setCurrentReportId(saved.id);
        trackEvent('REPORT', `Saved report: ${topic}`);
        alert("Report saved successfully to database!");
      } catch (e) {
        console.error("Save failed", e);
        alert("Failed to save report.");
      } finally {
        setIsSaving(false);
      }
  };

  const loadSavedReport = (report: SavedReport) => {
      setTopic(report.topic);
      setConfig(report.config);
      setSections(report.sections);
      setCoverImage(report.coverImage || '');
      setImageAnalyses(report.imageAnalyses || []);
      setCurrentReportId(report.id);
      setStep(2);
      setShowSavedList(false);
  };

  const handleDeleteReport = async (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      if (confirm("Are you sure you want to delete this report? This cannot be undone.")) {
          await deleteReport(id);
          const updated = await getReports();
          setSavedReports(updated);
      }
  };

  // --- Generation Handlers ---

  const handleGenerate = async () => {
    if (!topic) return;
    setLoading(true);
    setStep(2);
    setSections([]); 
    setImageAnalyses([]);
    setCurrentReportId(null); // New generation = new ID

    // 1. Analyze User Images First (Uses Gemini Vision)
    let analyses: string[] = [];
    if (config.referenceImages.length > 0) {
        setProgress(`Analyzing ${config.referenceImages.length} user-uploaded images (Gemini Vision)...`);
        analyses = await Promise.all(config.referenceImages.map(img => analyzeImageContent(img)));
        setImageAnalyses(analyses);
    }
    
    setProgress('Architecting report structure via Groq LPU...');
    
    try {
      // 2. Outline (Uses Groq)
      const outlineTitles = await generateReportOutline(topic, config);
      
      // Initialize sections
      const initialSections: ReportSection[] = outlineTitles.map((title, idx) => ({
        id: `sec-${idx}-${Date.now()}`,
        title,
        content: '',
        isProcessing: true,
        isLocked: false,
      }));

      // Add Appendix for User Uploaded Images
      if (config.referenceImages.length > 0) {
        initialSections.push({
            id: 'appendix-images',
            title: 'Appendix: Reference Figures & Analysis',
            content: 'The following section contains the analysis of reference materials provided by the author.',
            isProcessing: false,
            isLocked: true
        });
      }

      setSections(initialSections);

      // 3. Cover Image (Background) - Uses Gemini Image
      if (config.includeImages && !config.userImage) {
        generateReportImage(`Create a breathtaking, award-winning academic cover illustration for a report on "${topic}". 
        Style: ${config.tone === 'Creative' ? 'Futuristic, cinematic, highly detailed, vibrant colors' : 'Minimalist, professional, scientific, elegant'}. 
        Content: Visually represent the core concept of "${topic}" in a creative and attractive way. 
        Requirements: High resolution, 8k, suitable for a book cover.`).then(url => {
           if (url) setCoverImage(url);
        });
      } else if (config.userImage) {
        setCoverImage(config.userImage);
      }

      // 4. Process Sections (Uses Groq for text, Gemini for images)
      const sectionsToGenerate = initialSections.filter(s => s.id !== 'appendix-images');
      
      const BATCH_SIZE = 3; // Groq is fast, we can increase batch size
      for (let i = 0; i < sectionsToGenerate.length; i += BATCH_SIZE) {
        const batch = sectionsToGenerate.slice(i, i + BATCH_SIZE);
        setProgress(`Generating chapters ${i+1}-${Math.min(i+BATCH_SIZE, sectionsToGenerate.length)} via High-Speed Llama 3...`);
        
        await Promise.all(batch.map(async (sectionItem) => {
          try {
             // Text Generation (Groq)
             const content = await generateSectionContent(topic, sectionItem.title, config, outlineTitles, analyses);
             
             let imageUrl = undefined;
             
             // Image Generation (Gemini)
             const technicalKeywords = ['Results', 'Methodology', 'Design', 'Architecture', 'Comparison', 'Proposed', 'Analysis', 'System', 'Implementation', 'Data', 'Algorithm', 'Experiment'];
             const illustrativeKeywords = ['Introduction', 'Overview', 'Background', 'Future', 'Application', 'Impact', 'Evolution', 'Conclusion', 'Abstract', 'Review', 'Scope', 'Challenge'];
             
             const isTechnical = technicalKeywords.some(k => sectionItem.title.includes(k));
             const isIllustrative = illustrativeKeywords.some(k => sectionItem.title.includes(k));

             const needsImage = config.includeImages && (isTechnical || isIllustrative);
             
             if (needsImage) {
                const contextSnippet = content.length > 500 ? content.substring(0, 500) + "..." : content;
                let imgPrompt = '';
                if (isTechnical) {
                     let visualType = "scientific diagram, chart, or technical schematic";
                     if (sectionItem.title.includes("Results") || sectionItem.title.includes("Data") || sectionItem.title.includes("Comparison")) {
                         visualType = "statistical chart, data graph, or comparative plot (bar chart, line graph, or scatter plot)";
                     } else if (sectionItem.title.includes("Methodology") || sectionItem.title.includes("Architecture") || sectionItem.title.includes("System")) {
                         visualType = "system architecture diagram, flowchart, or technical block schematic";
                     } else if (sectionItem.title.includes("Algorithm") || sectionItem.title.includes("Process")) {
                         visualType = "algorithmic flowchart or process diagram";
                     }

                     imgPrompt = `Create a detailed ${visualType} for the section "${sectionItem.title}" in a report about "${topic}".
                     The image should visualize the following specific content from the section: "${contextSnippet.replace(/\n/g, ' ').substring(0, 300)}"
                     Requirements: Professional academic style, white background, clear labels, high resolution, suitable for a PhD paper.`;
                } else {
                     imgPrompt = `Create a visually striking, high-quality, and creative illustration for the section "${sectionItem.title}" regarding "${topic}".
                     The image should depict: "${contextSnippet.replace(/\n/g, ' ').substring(0, 300)}"
                     Requirements: Photorealistic, cinematic lighting, modern, attractive, cover-quality, thematic.`;
                }
                
                // Fire and forget image gen to speed up text display? No, let's await it to ensure state consistency
                try {
                  imageUrl = await generateReportImage(imgPrompt);
                } catch (imgErr) {
                   console.warn("Image generation failed for section", sectionItem.title);
                }
             }

             // Update state
             setSections(prev => prev.map(s => 
               s.id === sectionItem.id 
                 ? { ...s, content, imageUrl, isProcessing: false } 
                 : s
             ));
          } catch (e) {
             console.error(e);
             setSections(prev => prev.map(s => s.id === sectionItem.id ? { ...s, content: "Error generating section.", isProcessing: false } : s));
          }
        }));
      }

      // Track analytics
      trackEvent('REPORT', `Generated report on "${topic}"`, { format: config.format, pages: config.pageRange });
      setProgress('Finalizing...');
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setProgress('');
    }
  };

  const handleRegenerateImage = async (section: ReportSection) => {
    setRegeneratingImageId(section.id);
    const contextSnippet = section.content.substring(0, 500);
    const prompt = `Regenerate a high-quality academic illustration/diagram for the section "${section.title}" about "${topic}".
    Context: ${contextSnippet}. 
    Make it highly detailed, clear, and visually impressive.`;

    const newUrl = await generateReportImage(prompt);
    if (newUrl) {
      setSections(prev => prev.map(s => s.id === section.id ? { ...s, imageUrl: newUrl } : s));
    } else {
      alert("Failed to regenerate image. Please check API key/quota.");
    }
    setRegeneratingImageId(null);
  };

  const handleRegenerateSection = async (sectionId: string, instruction: string) => {
    const section = sections.find(s => s.id === sectionId);
    if (!section) return;

    setSections(prev => prev.map(s => s.id === sectionId ? { ...s, isProcessing: true } : s));

    try {
      const newContent = await regenerateSection(topic, section.title, section.content, instruction);
      setSections(prev => prev.map(s => s.id === sectionId ? { ...s, content: newContent, isProcessing: false } : s));
    } catch (e) {
      setSections(prev => prev.map(s => s.id === sectionId ? { ...s, isProcessing: false } : s));
    }
  };

  const handleDeleteSection = (id: string) => {
    if (confirm("Are you sure you want to delete this section?")) {
        setSections(prev => prev.filter(s => s.id !== id));
    }
  };

  const startEditing = (section: ReportSection) => {
      setEditingSectionId(section.id);
      setEditContent(section.content);
  };

  const saveEditing = () => {
      if (editingSectionId) {
          setSections(prev => prev.map(s => s.id === editingSectionId ? { ...s, content: editContent } : s));
          setEditingSectionId(null);
      }
  };

  const toggleLock = (id: string) => {
      setSections(prev => prev.map(s => s.id === id ? { ...s, isLocked: !s.isLocked } : s));
  };

  // AGENTIC CHAT HANDLER
  const handleChat = async (overrideInput?: string) => {
    const input = overrideInput || chatInput;
    if (!input.trim()) return;

    setChatProcessing(true);
    const newHistory = [...chatHistory, { role: 'user' as const, text: input }];
    setChatHistory(newHistory);
    setChatInput('');

    try {
      const { text, updates, imageUpdates } = await chatAndEditReport(newHistory, input, sections);
      
      setChatHistory([...newHistory, { role: 'model', text }]);
      
      // Handle Text Updates
      if (updates && updates.length > 0) {
          setSections(prev => {
              const newSections = [...prev];
              updates.forEach(u => {
                  const idx = newSections.findIndex(s => s.id === u.sectionId);
                  if (idx !== -1) {
                      newSections[idx] = { ...newSections[idx], content: u.content };
                  }
              });
              return newSections;
          });
          setChatHistory(prev => [...prev, { role: 'model', text: `✅ I have applied ${updates.length} text update(s) to the report.` }]);
      }

      // Handle Image Updates
      if (imageUpdates && imageUpdates.length > 0) {
          setSections(prev => {
             const newSections = [...prev];
             imageUpdates.forEach(img => {
                 const idx = newSections.findIndex(s => s.id === img.sectionId);
                 if (idx !== -1) {
                     newSections[idx] = { ...newSections[idx], imageUrl: img.imageUrl };
                 }
             });
             return newSections;
          });
          setChatHistory(prev => [...prev, { role: 'model', text: `🎨 I have regenerated ${imageUpdates.length} image(s) based on your request.` }]);
      }

    } catch (e) {
      console.error(e);
      setChatHistory([...newHistory, { role: 'model', text: "I encountered an error trying to process that." }]);
    } finally {
      setChatProcessing(false);
    }
  };

  const getFullReportText = () => {
    let fullText = `# ${topic}\n\n**Author:** ${config.author}  \n**Institution:** ${config.institution}\n\n---\n\n`;
    sections.forEach(s => {
        fullText += `\n\n## ${s.title}\n\n${s.content}`;
        if (s.imageUrl) fullText += `\n\n![${s.title} Image](${s.imageUrl})\n\n`;

        // Include user images + analysis in appendix section export
        if (s.id === 'appendix-images' && config.referenceImages.length > 0) {
            config.referenceImages.forEach((img, idx) => {
                const desc = imageAnalyses[idx] || "Reference image provided by author.";
                fullText += `\n\n![User Uploaded Figure ${idx + 1}](${img})\n\n**Figure A.${idx+1}:** ${desc}\n\n`;
            });
        }
    });
    return fullText;
  };

  const exportFile = (type: 'doc' | 'pdf' | 'latex') => {
    if (type === 'pdf') {
      window.print();
      return;
    }
    
    const fullContent = getFullReportText();

    if (type === 'doc') {
      const header = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head><meta charset='utf-8'><title>${topic}</title>
      <style>body { font-family: 'Times New Roman', serif; font-size: 12pt; }</style>
      </head><body>`;
      const footer = "</body></html>";
      
      let htmlContent = fullContent
        .replace(/^# (.*$)/gim, '<h1>$1</h1>')
        .replace(/^## (.*$)/gim, '<h2>$1</h2>')
        .replace(/^### (.*$)/gim, '<h3>$1</h3>')
        .replace(/\*\*(.*)\*\*/gim, '<b>$1</b>')
        .replace(/\*(.*)\*/gim, '<i>$1</i>')
        .replace(/\n/g, '<br>');
        
       // Replace images
       sections.forEach(s => {
          if (s.imageUrl) {
             const placeholder = `![${s.title} Image](${s.imageUrl})`;
             htmlContent = htmlContent.replace(placeholder, `<br><img src="${s.imageUrl}" width="500"><br>`);
          }
          if (s.id === 'appendix-images') {
             config.referenceImages.forEach((img, idx) => {
                const desc = imageAnalyses[idx] || "Reference image provided by author.";
                const ph = `![User Uploaded Figure ${idx + 1}](${img})`;
                htmlContent = htmlContent.replace(ph, `<br><img src="${img}" width="500"><br><i>Figure A.${idx+1}: ${desc}</i><br>`);
             });
          }
       });

      const file = new Blob([header + htmlContent + footer], {type: 'application/msword'});
      const element = document.createElement("a");
      element.href = URL.createObjectURL(file);
      element.download = `${topic.substring(0, 20)}.doc`;
      document.body.appendChild(element);
      element.click();
      return;
    }

    if (type === 'latex') {
        const mime = 'application/x-latex';
        const ext = 'tex';
        const element = document.createElement("a");
        const file = new Blob([fullContent], {type: mime});
        element.href = URL.createObjectURL(file);
        element.download = `report.${ext}`;
        document.body.appendChild(element);
        element.click();
    }
  };

  // Dynamic Class Generator based on Format
  const getFormatClasses = () => {
    switch (viewFormat) {
      case 'IEEE':
        return 'max-w-none px-8 font-serif text-[10pt] leading-tight text-justify'; 
      case 'APA':
        return 'max-w-3xl mx-auto font-serif text-[12pt] leading-loose'; 
      case 'Modern':
        return 'max-w-4xl mx-auto font-sans text-base leading-relaxed';
      case 'Classic':
        return 'max-w-3xl mx-auto font-serif text-lg leading-normal';
      default:
        return 'max-w-3xl mx-auto font-serif';
    }
  };

  return (
    <div className="max-w-[1600px] mx-auto space-y-8 h-[calc(100vh-6rem)]">
      {/* SAVED REPORTS MODAL OVERLAY */}
      {showSavedList && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-8 backdrop-blur-sm print-hidden">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[80vh] flex flex-col overflow-hidden animate-fade-in">
                  <div className="p-6 bg-royal-900 text-white flex justify-between items-center shrink-0">
                      <h3 className="text-xl font-bold font-serif">Saved Reports (Database)</h3>
                      <button onClick={() => setShowSavedList(false)} className="p-2 hover:bg-white/20 rounded-full transition">
                          <X className="w-5 h-5" />
                      </button>
                  </div>
                  <div className="overflow-y-auto p-8 grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50 flex-1">
                      {savedReports.length === 0 ? (
                          <div className="col-span-2 text-center py-12 text-slate-400">
                              <FolderOpen className="w-12 h-12 mx-auto mb-4 opacity-20" />
                              <p>No saved reports found in database.</p>
                          </div>
                      ) : (
                          savedReports.map(report => (
                              <div key={report.id} onClick={() => loadSavedReport(report)} className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm hover:shadow-xl hover:border-royal-gold cursor-pointer transition group relative">
                                  <div className="flex justify-between items-start mb-4">
                                      <div className="w-10 h-10 bg-royal-50 rounded-lg flex items-center justify-center text-royal-900 group-hover:bg-royal-900 group-hover:text-royal-gold transition-colors">
                                          <FileText className="w-5 h-5" />
                                      </div>
                                      <button 
                                        onClick={(e) => handleDeleteReport(e, report.id)}
                                        className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-full transition"
                                      >
                                          <Trash2 className="w-4 h-4" />
                                      </button>
                                  </div>
                                  <h4 className="font-bold text-royal-900 mb-1 line-clamp-2 h-12">{report.topic}</h4>
                                  <div className="text-xs text-slate-500 space-y-1">
                                      <p className="flex items-center gap-1"><Clock className="w-3 h-3" /> {new Date(report.updatedAt).toLocaleDateString()}</p>
                                      <p>{report.sections.length} Sections • {report.config.format}</p>
                                  </div>
                              </div>
                          ))
                      )}
                  </div>
              </div>
          </div>
      )}

      {step === 1 && (
        <div className="max-w-7xl mx-auto space-y-8 animate-fade-in">
            <div className="flex justify-between items-start">
                 <div className="text-center flex-1">
                    <h2 className="text-4xl font-serif font-bold text-royal-900 mb-4">Royal Report Generator</h2>
                    <p className="text-slate-600 max-w-2xl mx-auto flex items-center justify-center gap-2">
                      <Zap className="w-4 h-4 text-amber-500" />
                      Powered by Hybrid AI: <b>Groq LPU (Speed)</b> + <b>Gemini (Vision)</b>
                    </p>
                 </div>
                 <button 
                    onClick={() => setShowSavedList(true)}
                    className="absolute right-12 top-12 px-4 py-2 bg-white border border-slate-200 rounded-lg shadow-sm text-sm font-bold text-royal-900 hover:bg-slate-50 flex items-center gap-2"
                 >
                     <FolderOpen className="w-4 h-4 text-royal-gold" />
                     Saved Reports
                 </button>
            </div>
            
            <div className="bg-white rounded-2xl shadow-xl p-8 border border-slate-100">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-6">
                <div>
                    <label className="block text-sm font-bold text-royal-900 mb-2">Research Topic</label>
                    <input 
                    type="text" 
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="w-full p-4 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-royal-gold outline-none transition"
                    placeholder="e.g., Analysis of Neural Networks in Genomic Sequencing"
                    />
                </div>
                
                <div>
                    <label className="block text-sm font-bold text-royal-900 mb-2">Project Description / Context</label>
                    <textarea 
                    value={config.description}
                    onChange={(e) => setConfig({...config, description: e.target.value})}
                    className="w-full p-4 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-royal-gold outline-none transition h-32 resize-none"
                    placeholder="Describe the methodology, key algorithms used, specific hypothesis, or the main findings you want emphasized in the report..."
                    />
                </div>

                <div>
                    <label className="block text-sm font-bold text-royal-900 mb-2">Author Name</label>
                    <input 
                    type="text" 
                    value={config.author}
                    onChange={(e) => setConfig({...config, author: e.target.value})}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                </div>
                <div>
                    <label className="block text-sm font-bold text-royal-900 mb-2">Institution</label>
                    <input 
                    type="text" 
                    value={config.institution}
                    onChange={(e) => setConfig({...config, institution: e.target.value})}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                </div>
                </div>

                <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4">
                    <div>
                    <label className="block text-sm font-bold text-royal-900 mb-2">Format Style</label>
                    <select 
                        value={config.format}
                        onChange={(e: any) => setConfig({...config, format: e.target.value})}
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg"
                    >
                        <option value="IEEE">IEEE Standard</option>
                        <option value="APA">APA Style</option>
                        <option value="Modern">Modern Minimalist</option>
                        <option value="Classic">Classic Academic</option>
                    </select>
                    </div>
                    <div>
                    <label className="block text-sm font-bold text-royal-900 mb-2">Tone</label>
                    <select 
                        value={config.tone}
                        onChange={(e: any) => setConfig({...config, tone: e.target.value})}
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg"
                    >
                        <option value="Academic">Strictly Academic</option>
                        <option value="Professional">Business Professional</option>
                        <option value="Creative">Creative & Descriptive</option>
                    </select>
                    </div>
                </div>

                <div>
                    <label className="block text-sm font-bold text-royal-900 mb-2">Target Report Length (Approx Pages)</label>
                    <select
                    value={config.pageRange}
                    onChange={(e: any) => setConfig({...config, pageRange: e.target.value})}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg font-medium text-royal-900"
                    >
                    <option value="10-20">Short (10-20 Pages) - Ultra Fast</option>
                    <option value="20-40">Medium (20-40 Pages) - Standard</option>
                    <option value="50-100">Long (50-100 Pages) - PhD Level</option>
                    <option value="100+">Extensive (100+ Pages) - Deep Research</option>
                    </select>
                </div>

                {/* Image Options */}
                <div className="space-y-4">
                    <div className="flex items-center gap-4 p-4 bg-slate-50 rounded-lg border border-slate-200">
                    <input 
                        type="checkbox"
                        checked={config.includeImages}
                        onChange={(e) => setConfig({...config, includeImages: e.target.checked})}
                        className="w-5 h-5 text-royal-900 rounded focus:ring-royal-gold"
                    />
                    <label className="text-sm font-medium text-slate-700">Auto-generate Diagrams (Gemini)</label>
                    <ImageIcon className="w-4 h-4 text-royal-gold ml-auto" />
                    </div>

                    <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                    <label className="block text-sm font-medium text-slate-700 mb-2">Upload Reference Data/Images (Included in Output)</label>
                    <div className="flex flex-wrap gap-2 mb-2">
                        {config.referenceImages.map((img, idx) => (
                        <div key={idx} className="relative w-16 h-16 rounded overflow-hidden group">
                            <img src={img} alt="ref" className="w-full h-full object-cover" />
                            <button onClick={() => removeReferenceImage(idx)} className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition">
                            <X className="w-4 h-4 text-white" />
                            </button>
                        </div>
                        ))}
                        <label className="w-16 h-16 border-2 border-dashed border-slate-300 rounded flex items-center justify-center cursor-pointer hover:border-royal-gold transition">
                        <Plus className="w-6 h-6 text-slate-400" />
                        <input type="file" multiple accept="image/*" onChange={handleReferenceImageUpload} className="hidden" />
                        </label>
                    </div>
                    <p className="text-xs text-slate-500">The AI will analyze these images and include them with detailed descriptions in the final report.</p>
                    </div>

                    <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                    <label className="block text-sm font-medium text-slate-700 mb-2">Custom Front Page Cover</label>
                    <input 
                        type="file" 
                        accept="image/*"
                        onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                            const reader = new FileReader();
                            reader.onloadend = () => setConfig({...config, userImage: reader.result as string});
                            reader.readAsDataURL(file);
                        }
                        }}
                        className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-royal-gold file:text-royal-900 hover:file:bg-amber-400"
                    />
                    </div>
                </div>

                <button 
                    onClick={handleGenerate}
                    disabled={!topic || loading}
                    className="w-full py-4 bg-royal-900 text-white rounded-lg font-bold shadow-lg hover:bg-royal-800 transition-all flex items-center justify-center gap-2"
                >
                    {loading ? <RefreshCw className="animate-spin w-5 h-5" /> : <Wand2 className="w-5 h-5" />}
                    {loading ? 'Processing...' : 'Generate Extensive Report'}
                </button>
                </div>
            </div>
            </div>
        </div>
      )}

      {step === 2 && (
        <div className="flex h-full bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden relative">
          {/* Main Document View - Expands to fill space */}
          <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50">
             {/* Toolbar */}
             <div className="bg-white p-4 border-b border-slate-200 flex justify-between items-center z-20 print-hidden shrink-0 shadow-sm toolbar-ui">
                <div className="flex flex-col overflow-hidden mr-4">
                  <span className="font-serif font-bold text-royal-900 truncate">{topic}</span>
                  {loading && <span className="text-xs text-amber-600 animate-pulse flex items-center gap-1"><Zap className="w-3 h-3" /> {progress}</span>}
                </div>
                <div className="flex gap-2 items-center shrink-0">
                  {/* SAVE BUTTON */}
                  <button onClick={handleSaveReport} disabled={isSaving} className="flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 rounded hover:bg-emerald-100 font-bold mr-2 text-xs">
                      {isSaving ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />} {isSaving ? 'Saving...' : 'Save Progress'}
                  </button>

                  {/* Layout Switcher */}
                   <div className="hidden md:flex items-center gap-1 bg-slate-100 border border-slate-300 rounded p-0.5 mr-2">
                      <button onClick={() => setViewFormat('IEEE')} className={`px-2 py-1 text-xs rounded ${viewFormat === 'IEEE' ? 'bg-royal-900 text-white' : 'text-slate-600'}`}>IEEE</button>
                      <button onClick={() => setViewFormat('APA')} className={`px-2 py-1 text-xs rounded ${viewFormat === 'APA' ? 'bg-royal-900 text-white' : 'text-slate-600'}`}>APA</button>
                      <button onClick={() => setViewFormat('Modern')} className={`px-2 py-1 text-xs rounded ${viewFormat === 'Modern' ? 'bg-royal-900 text-white' : 'text-slate-600'}`}>Modern</button>
                   </div>

                  <button onClick={() => exportFile('doc')} className="text-xs flex items-center gap-1 bg-white border border-slate-300 px-3 py-1 rounded hover:bg-slate-50">
                     <FileText className="w-3 h-3" /> DOC
                  </button>
                  <button onClick={() => exportFile('latex')} className="text-xs flex items-center gap-1 bg-white border border-slate-300 px-3 py-1 rounded hover:bg-slate-50">
                     <Download className="w-3 h-3" /> LaTeX
                  </button>

                  <div className="relative">
                     <div className="flex shadow-sm rounded">
                        <button onClick={() => setShowPdfOptions(!showPdfOptions)} className="bg-royal-100 border border-royal-900 border-r-0 text-royal-900 px-2 py-1 rounded-l text-xs flex items-center gap-1 hover:bg-royal-200">
                           <Settings className="w-3 h-3" />
                        </button>
                        <button onClick={() => exportFile('pdf')} className="bg-royal-900 text-white px-3 py-1 rounded-r text-xs flex items-center gap-1 hover:bg-royal-800 font-medium">
                           <Download className="w-3 h-3" /> PDF
                        </button>
                     </div>
                     {showPdfOptions && (
                        <div className="absolute right-0 top-full mt-2 w-64 bg-white rounded-xl shadow-xl border border-slate-200 p-4 z-50">
                           {/* PDF Options (Same as previous) */}
                           <div className="space-y-4">
                              <h4 className="text-xs font-bold text-royal-900 uppercase">Print Settings</h4>
                              <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded">
                                 {['A4', 'Letter'].map(s => <button key={s} onClick={() => setPdfSettings(p => ({...p, size: s}))} className={`text-[10px] py-1 ${pdfSettings.size === s ? 'bg-white shadow' : ''}`}>{s}</button>)}
                              </div>
                           </div>
                        </div>
                     )}
                  </div>
                  
                  <button onClick={() => setIsChatOpen(!isChatOpen)} className="hidden lg:flex items-center text-slate-400 hover:text-royal-900 ml-4">
                     {isChatOpen ? <PanelRightClose className="w-5 h-5" /> : <PanelRightOpen className="w-5 h-5" />}
                  </button>
                </div>
             </div>
             
             {/* Report Editor Scroll Area */}
             <div className="overflow-y-auto flex-1 p-8 print-p-0 scroll-smooth">
                {/* Visual Styles for Format */}
                {viewFormat === 'IEEE' && (
                    <style>{`
                        .ieee-columns { column-count: 2; column-gap: 2rem; text-align: justify; }
                        @media (max-width: 768px) { .ieee-columns { column-count: 1; } }
                        .section-card { break-inside: auto; margin-bottom: 2rem; }
                        h2 { column-span: all; border-bottom: 2px solid #333; margin-bottom: 1rem; margin-top: 0; }
                    `}</style>
                )}

                <div id="printable-report" className={`${getFormatClasses()} min-h-screen bg-white shadow-sm print-shadow-none mx-auto relative`}>
                    
                    {/* COVER PAGE */}
                    <div className="cover-page flex flex-col items-center justify-center min-h-[90vh] text-center border-b border-slate-100 mb-12 pb-12 break-after-page relative overflow-hidden">
                        {coverImage && (
                          <div className="absolute inset-0 z-0 opacity-10 print-opacity-20">
                             <img src={coverImage} alt="Cover Background" className="w-full h-full object-cover" />
                          </div>
                        )}
                        <div className="relative z-10 p-12 max-w-4xl">
                           <div className="w-24 h-1 bg-royal-gold mx-auto mb-8" />
                           <h1 className="text-5xl md:text-6xl font-bold text-royal-900 mb-8 font-serif leading-tight">{topic}</h1>
                           <div className="text-xl text-slate-600 font-serif space-y-2 mb-12">
                              <p className="font-bold text-royal-800">{config.author}</p>
                              <p>{config.institution}</p>
                              <p className="text-sm text-slate-400 mt-4 uppercase tracking-widest">{new Date().toLocaleDateString()}</p>
                           </div>
                        </div>
                    </div>

                    {/* Report Body */}
                    <div className={`report-body ${viewFormat === 'IEEE' ? 'ieee-columns' : ''}`}>
                      {sections.map((section) => (
                         <div key={section.id} className="section-card mb-8 group relative break-inside-avoid">
                             {/* Section Hover Controls (Hidden in Print) */}
                             <div className="absolute -left-12 top-0 bottom-0 w-10 flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition print-hidden">
                                <button onClick={() => toggleLock(section.id)} className={`p-2 rounded-full shadow ${section.isLocked ? 'bg-amber-100 text-amber-600' : 'bg-white text-slate-400'}`}>
                                   {section.isLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                                </button>
                                <button onClick={() => startEditing(section)} className="p-2 bg-white text-slate-600 rounded-full shadow hover:text-royal-900">
                                   <Edit2 className="w-4 h-4" />
                                </button>
                                <button onClick={() => handleDeleteSection(section.id)} className="p-2 bg-white text-red-400 rounded-full shadow hover:text-red-600">
                                   <Trash2 className="w-4 h-4" />
                                </button>
                             </div>

                             <h2 className="text-2xl font-bold text-royal-900 mb-4 font-serif">{section.title}</h2>
                             
                             {section.isProcessing ? (
                               <div className="animate-pulse space-y-3">
                                 <div className="h-4 bg-slate-200 rounded w-3/4"></div>
                                 <div className="h-4 bg-slate-200 rounded w-full"></div>
                                 <div className="h-4 bg-slate-200 rounded w-5/6"></div>
                               </div>
                             ) : (
                               <>
                                 {editingSectionId === section.id ? (
                                    <div className="mb-4">
                                       <textarea 
                                         value={editContent}
                                         onChange={(e) => setEditContent(e.target.value)}
                                         className="w-full h-64 p-4 border border-royal-200 rounded-lg focus:ring-2 focus:ring-royal-gold outline-none font-serif"
                                       />
                                       <div className="flex justify-end gap-2 mt-2">
                                          <button onClick={() => setEditingSectionId(null)} className="px-3 py-1 text-sm text-slate-500 hover:bg-slate-100 rounded">Cancel</button>
                                          <button onClick={saveEditing} className="px-3 py-1 text-sm bg-royal-900 text-white rounded hover:bg-royal-800">Save Changes</button>
                                       </div>
                                    </div>
                                 ) : (
                                    <div className="prose prose-slate max-w-none prose-p:text-justify prose-headings:font-serif">
                                       {section.content.split('\n').map((para, i) => {
                                          if (para.trim().startsWith('#')) return null; // Skip markdown headers as we render title separately
                                          if (para.trim() === '') return <br key={i} />;
                                          return <p key={i} className="mb-4 text-slate-800 leading-relaxed">{para.replace(/\*\*/g, '')}</p>;
                                       })}
                                    </div>
                                 )}

                                 {/* Generated Image & Controls */}
                                 {section.id !== 'appendix-images' && config.includeImages && (
                                     <div className="my-8 break-inside-avoid group/image relative border border-slate-100 rounded-lg p-2 bg-slate-50/50">
                                        {/* Image Loading State */}
                                        {regeneratingImageId === section.id && (
                                            <div className="absolute inset-0 bg-white/80 z-10 flex flex-col items-center justify-center backdrop-blur-sm rounded-lg">
                                                <RefreshCw className="w-8 h-8 text-royal-gold animate-spin mb-2" />
                                                <p className="text-xs font-bold text-royal-900">Generating Visuals...</p>
                                            </div>
                                        )}

                                        {section.imageUrl ? (
                                            <div className="relative">
                                                <img src={section.imageUrl} alt={section.title} className="w-full rounded-lg shadow-sm" />
                                                <div className="absolute top-2 right-2 opacity-0 group-hover/image:opacity-100 transition print-hidden">
                                                    <button 
                                                        onClick={() => handleRegenerateImage(section)} 
                                                        className="bg-black/70 hover:bg-black text-white p-2 rounded-lg text-xs font-bold flex items-center gap-1 shadow-lg"
                                                    >
                                                        <RefreshCw className="w-3 h-3" /> Regenerate
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="flex flex-col items-center justify-center py-8 border-2 border-dashed border-slate-200 rounded-lg text-slate-400 hover:border-royal-gold hover:text-royal-900 transition cursor-pointer" onClick={() => handleRegenerateImage(section)}>
                                                 <ImageIcon className="w-8 h-8 mb-2 opacity-50" />
                                                 <p className="text-sm font-medium">Generate Figure for this Section</p>
                                            </div>
                                        )}
                                        <p className="text-center text-xs text-slate-500 mt-2 italic font-serif">Figure: Visualization of {section.title}</p>
                                     </div>
                                 )}

                                 {/* Appendix Images logic specific to the appendix section */}
                                 {section.id === 'appendix-images' && config.referenceImages.length > 0 && (
                                     <div className="grid grid-cols-1 gap-8 mt-6">
                                         {config.referenceImages.map((img, idx) => (
                                             <div key={idx} className="break-inside-avoid bg-slate-50 p-4 rounded-xl border border-slate-200">
                                                 <img src={img} alt={`Ref ${idx}`} className="w-full rounded-lg shadow-sm mb-4 max-h-[500px] object-contain bg-white" />
                                                 <div className="font-serif text-sm">
                                                     <span className="font-bold text-royal-900 block mb-1">Figure A.{idx + 1}: Reference Analysis</span>
                                                     <p className="text-slate-700 leading-relaxed">{imageAnalyses[idx] || "Analysis in progress..."}</p>
                                                 </div>
                                             </div>
                                         ))}
                                     </div>
                                 )}
                               </>
                             )}
                         </div>
                      ))}
                    </div>

                    {/* Footer for PDF */}
                    <div className="report-footer print-hidden">
                       Generated by ScholarGenius AI • {new Date().getFullYear()} • Private & Confidential
                    </div>
                </div>
             </div>
          </div>

          {/* AI Chat Sidebar */}
          {isChatOpen && (
             <div className="w-96 bg-white border-l border-slate-200 flex flex-col shadow-2xl z-30 print-hidden shrink-0 transition-all duration-300">
                <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-royal-50">
                   <h3 className="font-bold text-royal-900 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-royal-gold" />
                      Editor Assistant
                   </h3>
                   <button onClick={() => setIsChatOpen(false)} className="text-slate-400 hover:text-royal-900">
                      <PanelRightClose className="w-4 h-4" />
                   </button>
                </div>
                
                <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
                   {chatHistory.length === 0 && (
                      <div className="text-center py-8 text-slate-400">
                         <MessageSquare className="w-12 h-12 mx-auto mb-2 opacity-20" />
                         <p className="text-sm">Ask me to refine sections, add details, or change the tone.</p>
                      </div>
                   )}
                   {chatHistory.map((msg, i) => (
                      <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                         <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                            msg.role === 'user' 
                             ? 'bg-royal-900 text-white rounded-br-none' 
                             : 'bg-white border border-slate-200 text-slate-700 rounded-bl-none shadow-sm'
                         }`}>
                            {msg.text}
                         </div>
                      </div>
                   ))}
                   {chatProcessing && (
                      <div className="flex justify-start">
                         <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-none px-4 py-3 shadow-sm flex gap-2 items-center">
                            <div className="w-2 h-2 bg-royal-gold rounded-full animate-bounce" />
                            <div className="w-2 h-2 bg-royal-gold rounded-full animate-bounce delay-75" />
                            <div className="w-2 h-2 bg-royal-gold rounded-full animate-bounce delay-150" />
                         </div>
                      </div>
                   )}
                </div>

                <div className="p-4 bg-white border-t border-slate-200">
                   {showAiActions && (
                      <div className="grid grid-cols-2 gap-2 mb-3 animate-fade-in-up">
                         {['Make it more formal', 'Expand details', 'Fix grammar', 'Regenerate Image for Results'].map(action => (
                            <button 
                               key={action}
                               onClick={() => handleChat(action)}
                               className="text-xs py-2 bg-slate-100 hover:bg-royal-100 text-slate-600 hover:text-royal-900 rounded-lg transition"
                            >
                               {action}
                            </button>
                         ))}
                      </div>
                   )}
                   
                   <div className="relative">
                      <button 
                        onClick={() => setShowAiActions(!showAiActions)}
                        className="absolute left-3 top-3 text-royal-gold hover:text-royal-900 transition"
                      >
                         <Wand2 className="w-4 h-4" />
                      </button>
                      <input 
                         type="text" 
                         value={chatInput}
                         onChange={(e) => setChatInput(e.target.value)}
                         onKeyDown={(e) => e.key === 'Enter' && handleChat()}
                         placeholder="Type instructions (e.g., 'Change Fig 1 to be blue')"
                         className="w-full pl-10 pr-10 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-royal-gold outline-none text-sm"
                      />
                      <button 
                         onClick={() => handleChat()}
                         disabled={!chatInput.trim() || chatProcessing}
                         className="absolute right-2 top-2 p-1.5 bg-royal-900 text-white rounded-lg hover:bg-royal-800 disabled:opacity-50 transition"
                      >
                         <Send className="w-4 h-4" />
                      </button>
                   </div>
                </div>
             </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ReportGenerator;