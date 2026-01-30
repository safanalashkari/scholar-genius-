

import React, { useEffect, useState } from 'react';
import { BarChart3, FileText, BookOpen, Search, Clock, Award, TrendingUp, ChevronRight, FolderOpen, AlignLeft, Link as LinkIcon, Trash2 } from 'lucide-react';
import { AnalyticsStats, getAnalyticsStats } from '../services/analyticsService';
import { getReports, getSummaries, getCitations, deleteReport, deleteSummary, deleteCitation } from '../services/storageService';
import { SavedReport, SavedSummary, SavedCitation } from '../types';

interface AnalyticsDashboardProps {
  onOpenReport: (report: SavedReport) => void;
  onOpenSummary: (summary: SavedSummary) => void;
  onOpenCitation: (citation: SavedCitation) => void;
}

const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({ onOpenReport, onOpenSummary, onOpenCitation }) => {
  const [stats, setStats] = useState<AnalyticsStats | null>(null);
  
  // Archive Data
  const [savedReports, setSavedReports] = useState<SavedReport[]>([]);
  const [savedSummaries, setSavedSummaries] = useState<SavedSummary[]>([]);
  const [savedCitations, setSavedCitations] = useState<SavedCitation[]>([]);
  
  // Tabs State
  const [archiveTab, setArchiveTab] = useState<'reports' | 'summaries' | 'citations'>('reports');

  const fetchData = async () => {
        const statsData = await getAnalyticsStats();
        setStats(statsData);

        const reportsData = await getReports();
        setSavedReports(reportsData);

        const summariesData = await getSummaries();
        setSavedSummaries(summariesData);

        const citationsData = await getCitations();
        setSavedCitations(citationsData);
    };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleDelete = async (e: React.MouseEvent, id: string, type: 'report' | 'summary' | 'citation') => {
      e.stopPropagation();
      if (!confirm("Are you sure you want to delete this item?")) return;
      
      if (type === 'report') await deleteReport(id);
      if (type === 'summary') await deleteSummary(id);
      if (type === 'citation') await deleteCitation(id);
      
      fetchData(); // Refresh list
  };

  if (!stats) return (
     <div className="flex justify-center items-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-royal-900 border-t-transparent rounded-full"></div>
     </div>
  );

  const getMaxSummaryCount = () => {
    const values = Object.values(stats.summaryDistribution) as number[];
    return values.length > 0 ? Math.max(...values) : 1;
  };

  const maxVal = getMaxSummaryCount();

  const cards = [
    { label: 'Generated Reports', value: stats.totalReports, icon: FileText, color: 'bg-indigo-100 text-indigo-700' },
    { label: 'Summaries Analyzed', value: stats.totalSummaries, icon: BookOpen, color: 'bg-emerald-100 text-emerald-700' },
    { label: 'Citations Verified', value: stats.totalCitations, icon: Search, color: 'bg-amber-100 text-amber-700' },
  ];

  return (
    <div className="max-w-7xl mx-auto animate-fade-in space-y-8 pb-12">
      <div className="mb-8">
        <h2 className="text-4xl font-serif font-bold text-royal-900 mb-2">Research Impact Dashboard</h2>
        <p className="text-slate-500">Real-time metrics on your scholarly productivity and AI utilization.</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {cards.map((card, idx) => (
            <div key={idx} className="bg-white p-6 rounded-2xl shadow-xl border border-slate-100 flex items-center justify-between">
                <div>
                    <p className="text-slate-500 text-sm font-bold uppercase tracking-wider">{card.label}</p>
                    <p className="text-4xl font-serif font-bold text-royal-900 mt-2">{card.value}</p>
                </div>
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${card.color}`}>
                    <card.icon className="w-6 h-6" />
                </div>
            </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* LEFT COLUMN: Archive & Charts */}
        <div className="lg:col-span-2 space-y-8">
            
            {/* UNIFIED RESEARCH ARCHIVE */}
            <div className="bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden min-h-[400px]">
                <div className="p-6 border-b border-slate-100 bg-royal-50">
                    <div className="flex justify-between items-center mb-4">
                         <h3 className="text-xl font-bold text-royal-900 flex items-center gap-2">
                            <FolderOpen className="w-5 h-5 text-royal-gold" />
                            Research Archive
                        </h3>
                    </div>
                    {/* Archive Tabs */}
                    <div className="flex gap-2">
                        <button 
                            onClick={() => setArchiveTab('reports')} 
                            className={`px-4 py-2 text-sm font-bold rounded-lg transition ${archiveTab === 'reports' ? 'bg-royal-900 text-white shadow' : 'bg-white text-slate-500 hover:bg-slate-100'}`}
                        >
                            Reports ({savedReports.length})
                        </button>
                        <button 
                            onClick={() => setArchiveTab('summaries')} 
                            className={`px-4 py-2 text-sm font-bold rounded-lg transition ${archiveTab === 'summaries' ? 'bg-royal-900 text-white shadow' : 'bg-white text-slate-500 hover:bg-slate-100'}`}
                        >
                            Summaries ({savedSummaries.length})
                        </button>
                        <button 
                            onClick={() => setArchiveTab('citations')} 
                            className={`px-4 py-2 text-sm font-bold rounded-lg transition ${archiveTab === 'citations' ? 'bg-royal-900 text-white shadow' : 'bg-white text-slate-500 hover:bg-slate-100'}`}
                        >
                            Citations ({savedCitations.length})
                        </button>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    {archiveTab === 'reports' && (
                        <table className="w-full text-left">
                            <thead>
                                <tr className="text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                                    <th className="p-4 pl-6">Topic</th>
                                    <th className="p-4">Format</th>
                                    <th className="p-4">Sections</th>
                                    <th className="p-4">Last Updated</th>
                                    <th className="p-4">Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {savedReports.length === 0 ? (
                                    <tr><td colSpan={5} className="p-8 text-center text-slate-400 italic">No reports saved.</td></tr>
                                ) : (
                                    savedReports.map((report) => (
                                        <tr key={report.id} onClick={() => onOpenReport(report)} className="hover:bg-slate-50 transition cursor-pointer group border-b border-slate-50 last:border-0">
                                            <td className="p-4 pl-6 font-bold text-royal-900 group-hover:text-amber-600 transition truncate max-w-xs">{report.topic}</td>
                                            <td className="p-4"><span className="bg-slate-100 px-2 py-1 rounded text-xs border border-slate-200">{report.config.format}</span></td>
                                            <td className="p-4 text-sm text-slate-600">{report.sections.length}</td>
                                            <td className="p-4 text-xs text-slate-400">{new Date(report.updatedAt).toLocaleDateString()}</td>
                                            <td className="p-4 flex gap-2">
                                                <button onClick={(e) => handleDelete(e, report.id, 'report')} className="p-2 hover:bg-red-50 text-slate-300 hover:text-red-500 rounded"><Trash2 className="w-4 h-4" /></button>
                                                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-royal-gold mt-2" />
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    )}

                    {archiveTab === 'summaries' && (
                        <table className="w-full text-left">
                            <thead>
                                <tr className="text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                                    <th className="p-4 pl-6">Title / File</th>
                                    <th className="p-4">Views</th>
                                    <th className="p-4">Created</th>
                                    <th className="p-4">Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {savedSummaries.length === 0 ? (
                                    <tr><td colSpan={4} className="p-8 text-center text-slate-400 italic">No summaries saved.</td></tr>
                                ) : (
                                    savedSummaries.map((s) => (
                                        <tr key={s.id} onClick={() => onOpenSummary(s)} className="hover:bg-slate-50 transition cursor-pointer group border-b border-slate-50 last:border-0">
                                            <td className="p-4 pl-6 font-bold text-royal-900 group-hover:text-emerald-600 transition flex items-center gap-2">
                                                <AlignLeft className="w-4 h-4 text-slate-400" />
                                                {s.title}
                                            </td>
                                            <td className="p-4 text-sm text-slate-600">{Object.keys(s.analyses).length} tabs</td>
                                            <td className="p-4 text-xs text-slate-400">{new Date(s.createdAt).toLocaleDateString()}</td>
                                            <td className="p-4 flex gap-2">
                                                <button onClick={(e) => handleDelete(e, s.id, 'summary')} className="p-2 hover:bg-red-50 text-slate-300 hover:text-red-500 rounded"><Trash2 className="w-4 h-4" /></button>
                                                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-royal-gold mt-2" />
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    )}

                    {archiveTab === 'citations' && (
                        <table className="w-full text-left">
                            <thead>
                                <tr className="text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100">
                                    <th className="p-4 pl-6">Query</th>
                                    <th className="p-4">Sources</th>
                                    <th className="p-4">Date</th>
                                    <th className="p-4">Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {savedCitations.length === 0 ? (
                                    <tr><td colSpan={4} className="p-8 text-center text-slate-400 italic">No searches saved.</td></tr>
                                ) : (
                                    savedCitations.map((c) => (
                                        <tr key={c.id} onClick={() => onOpenCitation(c)} className="hover:bg-slate-50 transition cursor-pointer group border-b border-slate-50 last:border-0">
                                            <td className="p-4 pl-6 font-bold text-royal-900 group-hover:text-amber-600 transition flex items-center gap-2">
                                                <LinkIcon className="w-4 h-4 text-slate-400" />
                                                <span className="truncate max-w-xs block">{c.query}</span>
                                            </td>
                                            <td className="p-4 text-sm text-slate-600">{c.results.chunks.length} Found</td>
                                            <td className="p-4 text-xs text-slate-400">{new Date(c.createdAt).toLocaleDateString()}</td>
                                            <td className="p-4 flex gap-2">
                                                <button onClick={(e) => handleDelete(e, c.id, 'citation')} className="p-2 hover:bg-red-50 text-slate-300 hover:text-red-500 rounded"><Trash2 className="w-4 h-4" /></button>
                                                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-royal-gold mt-2" />
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>

            {/* Analysis Chart */}
            <div className="bg-white p-8 rounded-2xl shadow-xl border border-slate-100">
                <div className="flex items-center justify-between mb-8">
                    <h3 className="text-xl font-bold text-royal-900 flex items-center gap-2">
                        <TrendingUp className="w-5 h-5 text-royal-gold" />
                        Analysis Type Distribution
                    </h3>
                </div>
                
                <div className="space-y-4">
                    {Object.keys(stats.summaryDistribution).length === 0 && (
                        <div className="text-center py-6 text-slate-400">No data available yet.</div>
                    )}
                    {Object.entries(stats.summaryDistribution).map(([type, count], idx) => (
                        <div key={idx} className="space-y-1">
                            <div className="flex justify-between text-sm font-medium">
                                <span className="text-royal-900">{type}</span>
                                <span className="text-slate-500">{count as number}</span>
                            </div>
                            <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden">
                                <div 
                                    className="h-full bg-gradient-to-r from-royal-900 to-royal-800 rounded-full transition-all duration-1000"
                                    style={{ width: `${((count as number) / maxVal) * 100}%` }}
                                />
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>

        {/* RIGHT COLUMN: Activity & Status */}
        <div className="lg:col-span-1 bg-white p-8 rounded-2xl shadow-xl border border-slate-100 h-fit sticky top-6">
             <h3 className="text-xl font-bold text-royal-900 flex items-center gap-2 mb-6">
                <Clock className="w-5 h-5 text-royal-gold" />
                Recent Activity
            </h3>
            <div className="space-y-6">
                {stats.recentEvents.length === 0 && (
                     <div className="text-center py-8 text-slate-400 italic">Activity log is empty.</div>
                )}
                {stats.recentEvents.map((event, idx) => (
                    <div key={idx} className="flex gap-4 items-start relative">
                         {idx !== stats.recentEvents.length - 1 && <div className="absolute left-[3px] top-3 bottom-[-20px] w-0.5 bg-slate-100" />}
                        <div className="mt-1 w-2 h-2 rounded-full bg-royal-gold shrink-0 shadow-[0_0_8px_rgba(212,175,55,0.6)] z-10" />
                        <div>
                            <p className="text-sm font-bold text-royal-900 leading-tight">{event.detail}</p>
                            <p className="text-xs text-slate-400 mt-1">
                                {new Date(event.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                            </p>
                        </div>
                    </div>
                ))}
            </div>
            
            <div className="mt-8 pt-6 border-t border-slate-100">
                <div className="bg-royal-50 rounded-lg p-4 flex gap-4 items-center">
                    <Award className="w-8 h-8 text-royal-gold" />
                    <div>
                        <p className="text-xs font-bold text-royal-900 uppercase">Productivity Status</p>
                        <p className="text-sm text-slate-600">
                            {stats.totalReports > 5 ? "Distinguished Scholar" : stats.totalReports > 0 ? "Active Researcher" : "Novice"}
                        </p>
                    </div>
                </div>
            </div>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsDashboard;