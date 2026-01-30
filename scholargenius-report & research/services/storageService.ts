

import { ReportSection, ReportConfig, SavedReport, SavedSummary, SavedCitation } from '../types';
import { dbService } from './db';

// --- Report Persistence ---

export const saveReport = async (
    topic: string, 
    config: ReportConfig, 
    sections: ReportSection[], 
    coverImage?: string, 
    imageAnalyses?: string[],
    existingId?: string
): Promise<SavedReport> => {
  
  let reportToSave: SavedReport;

  if (existingId) {
      const existing = await dbService.get<SavedReport>('reports', existingId);
      if (existing) {
        reportToSave = {
            ...existing,
            topic,
            config,
            sections,
            coverImage,
            imageAnalyses,
            updatedAt: Date.now()
        };
      } else {
         reportToSave = {
            id: existingId,
            topic,
            config,
            sections,
            coverImage,
            imageAnalyses,
            createdAt: Date.now(),
            updatedAt: Date.now()
         };
      }
  } else {
      reportToSave = {
        id: Date.now().toString(),
        topic,
        config,
        sections,
        coverImage,
        imageAnalyses,
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
  }
  
  await dbService.add('reports', reportToSave);
  return reportToSave;
};

export const getReports = async (): Promise<SavedReport[]> => {
  try {
    const reports = await dbService.getAll<SavedReport>('reports');
    return reports.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (e) {
    console.error("Failed to load reports", e);
    return [];
  }
};

export const deleteReport = async (id: string): Promise<void> => {
  await dbService.delete('reports', id);
};

// --- Summary Persistence ---

export const saveSummary = async (
  title: string,
  analyses: Record<string, string>,
  fileData?: { name: string, type: string, data: Blob },
  originalText?: string,
  existingId?: string
): Promise<SavedSummary> => {
  const summary: SavedSummary = {
    id: existingId || Date.now().toString(),
    title,
    analyses,
    fileData,
    originalText,
    createdAt: existingId ? (await dbService.get<SavedSummary>('summaries', existingId))?.createdAt || Date.now() : Date.now(),
    updatedAt: Date.now()
  };

  await dbService.add('summaries', summary);
  return summary;
};

export const getSummaries = async (): Promise<SavedSummary[]> => {
  try {
    const items = await dbService.getAll<SavedSummary>('summaries');
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (e) {
    return [];
  }
};

export const deleteSummary = async (id: string): Promise<void> => {
  await dbService.delete('summaries', id);
};

// --- Citation Persistence ---

export const saveCitationSearch = async (
  query: string,
  results: { text: string, chunks: any[] },
  mode: 'text' | 'file'
): Promise<SavedCitation> => {
  const citation: SavedCitation = {
    id: Date.now().toString(),
    query: query.substring(0, 50) + (query.length > 50 ? '...' : ''),
    mode,
    results,
    createdAt: Date.now()
  };
  await dbService.add('citations', citation);
  return citation;
};

export const getCitations = async (): Promise<SavedCitation[]> => {
  try {
    const items = await dbService.getAll<SavedCitation>('citations');
    return items.sort((a, b) => b.createdAt - a.createdAt);
  } catch (e) {
    return [];
  }
};

export const deleteCitation = async (id: string): Promise<void> => {
  await dbService.delete('citations', id);
};
