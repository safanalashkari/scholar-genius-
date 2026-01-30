

export enum AppView {
  AUTH = 'AUTH',
  DASHBOARD = 'DASHBOARD',
  REPORT_GENERATOR = 'REPORT_GENERATOR',
  SUMMARIZER = 'SUMMARIZER',
  CITATION_FINDER = 'CITATION_FINDER',
  ANALYTICS = 'ANALYTICS',
  PLAGIARISM_CHECKER = 'PLAGIARISM_CHECKER',
}

export interface User {
  username: string;
  role: 'Scholar' | 'Student' | 'Researcher';
}

export interface ReportConfig {
  title: string;
  author: string;
  institution: string;
  format: 'IEEE' | 'Modern' | 'Classic' | 'APA';
  tone: 'Academic' | 'Professional' | 'Creative';
  includeImages: boolean;
  pageRange: string; // e.g. "10-20", "50-100"
  userImage?: string; // base64 for cover
  referenceImages: string[]; // base64 list for content analysis
  description: string; // User provided project description/context
}

// New Modular Architecture
export interface ReportSection {
  id: string;
  title: string;
  content: string; // The markdown content of just this section
  imageUrl?: string;
  isProcessing: boolean;
  isLocked: boolean; // If true, batch regeneration won't touch it
}

export interface GeneratedReport {
  content: string; // Markdown
  imageUrl?: string;
  sections: string[];
}

export interface SavedReport {
  id: string;
  topic: string;
  config: ReportConfig;
  sections: ReportSection[];
  createdAt: number;
  updatedAt: number;
  coverImage?: string;
  imageAnalyses?: string[];
}

export interface SavedSummary {
  id: string;
  title: string; // Filename or "Text Analysis - [Date]"
  originalText?: string; // If text mode
  fileData?: { name: string, type: string, data: Blob }; // If file mode
  analyses: Record<string, string>; // Maps type (Brief, Detailed) to content
  createdAt: number;
  updatedAt: number;
}

export interface SavedCitation {
  id: string;
  query: string;
  mode: 'text' | 'file';
  results: { text: string, chunks: any[] };
  createdAt: number;
}

export interface CitationResult {
  text: string;
  url: string;
  title: string;
}

export interface PlagiarismResult {
  score: number; // 0 to 100 (100 = Original, 0 = Plagiarized)
  analysis: string;
  matches: {
    segment: string;
    source: string;
    similarity: string;
  }[];
}

export interface SummaryConfig {
  type: 'Brief' | 'Detailed' | 'Methodology' | 'Findings' | 'KeyPoints' | 'References' | 'FullAnalysis';
  file?: File;
  text?: string;
}