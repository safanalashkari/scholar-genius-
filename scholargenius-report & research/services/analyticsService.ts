import { dbService } from './db';

export interface AnalyticsEvent {
  id: string;
  type: 'REPORT' | 'SUMMARY' | 'CITATION' | 'LOGIN' | 'PLAGIARISM_CHECK';
  detail: string;
  timestamp: number;
  meta?: any;
}

export interface AnalyticsStats {
  totalReports: number;
  totalSummaries: number;
  totalCitations: number;
  summaryDistribution: Record<string, number>;
  recentEvents: AnalyticsEvent[];
}

export const trackEvent = async (type: AnalyticsEvent['type'], detail: string, meta?: any) => {
  try {
    const newEvent: AnalyticsEvent = {
      id: Math.random().toString(36).substr(2, 9) + Date.now().toString(),
      type,
      detail,
      timestamp: Date.now(),
      meta
    };
    await dbService.add('analytics', newEvent);
  } catch (e) {
    console.error("Analytics Error", e);
  }
};

export const getAnalyticsStats = async (): Promise<AnalyticsStats> => {
  try {
    const events = await dbService.getAll<AnalyticsEvent>('analytics');
    
    // Process data on read (simulating a backend aggregation query)
    const stats: AnalyticsStats = {
      totalReports: events.filter(e => e.type === 'REPORT').length,
      totalSummaries: events.filter(e => e.type === 'SUMMARY').length,
      totalCitations: events.filter(e => e.type === 'CITATION').length,
      summaryDistribution: {},
      recentEvents: events.sort((a, b) => b.timestamp - a.timestamp).slice(0, 10)
    };

    // Calculate distribution of summaries
    events.filter(e => e.type === 'SUMMARY').forEach(e => {
      const subType = e.meta?.summaryType || 'General';
      stats.summaryDistribution[subType] = (stats.summaryDistribution[subType] || 0) + 1;
    });

    return stats;
  } catch (e) {
    return {
      totalReports: 0,
      totalSummaries: 0,
      totalCitations: 0,
      summaryDistribution: {},
      recentEvents: []
    };
  }
};