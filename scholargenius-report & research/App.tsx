

import React, { useState, useEffect } from 'react';
import Layout from './components/Layout';
import Auth from './components/Auth';
import ReportGenerator from './components/ReportGenerator';
import Summarizer from './components/Summarizer';
import CitationFinder from './components/CitationFinder';
import AnalyticsDashboard from './components/AnalyticsDashboard';
import PlagiarismChecker from './components/PlagiarismChecker';
import { AppView, User, SavedReport, SavedSummary, SavedCitation } from './types';
import { getSession, logout } from './services/authService';

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [currentView, setCurrentView] = useState<AppView>(AppView.ANALYTICS);
  const [isLoading, setIsLoading] = useState(true);
  
  // State for persistent navigation
  const [reportToOpen, setReportToOpen] = useState<SavedReport | null>(null);
  const [summaryToOpen, setSummaryToOpen] = useState<SavedSummary | null>(null);
  const [citationToOpen, setCitationToOpen] = useState<SavedCitation | null>(null);

  useEffect(() => {
    const initSession = async () => {
      try {
        const session = await getSession();
        if (session) {
          setUser(session);
        }
      } catch (e) {
        console.error("Auth init failed", e);
      } finally {
        setIsLoading(false);
      }
    };
    initSession();
  }, []);

  const handleLogin = (newUser: User) => {
    setUser(newUser);
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
  };

  const handleOpenReport = (report: SavedReport) => {
      setReportToOpen(report);
      setCurrentView(AppView.REPORT_GENERATOR);
  };

  const handleOpenSummary = (summary: SavedSummary) => {
      setSummaryToOpen(summary);
      setCurrentView(AppView.SUMMARIZER);
  };

  const handleOpenCitation = (citation: SavedCitation) => {
      setCitationToOpen(citation);
      setCurrentView(AppView.CITATION_FINDER);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
           <div className="animate-spin w-12 h-12 border-4 border-royal-900 border-t-transparent rounded-full"></div>
           <p className="text-royal-900 font-serif font-bold animate-pulse">Initializing Secure Backend...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Auth onLogin={handleLogin} />;
  }

  const renderView = () => {
    switch (currentView) {
      case AppView.ANALYTICS:
        return <AnalyticsDashboard 
                  onOpenReport={handleOpenReport} 
                  onOpenSummary={handleOpenSummary}
                  onOpenCitation={handleOpenCitation}
                />;
      case AppView.REPORT_GENERATOR:
        return <ReportGenerator initialReport={reportToOpen} />;
      case AppView.SUMMARIZER:
        return <Summarizer initialSummary={summaryToOpen} />;
      case AppView.CITATION_FINDER:
        return <CitationFinder initialSearch={citationToOpen} />;
      case AppView.PLAGIARISM_CHECKER:
        return <PlagiarismChecker />;
      default:
        return <AnalyticsDashboard 
                  onOpenReport={handleOpenReport} 
                  onOpenSummary={handleOpenSummary}
                  onOpenCitation={handleOpenCitation}
                />;
    }
  };

  return (
    <Layout 
      currentView={currentView} 
      onChangeView={(view) => {
          setCurrentView(view);
          // Clear selected items if navigating away manually
          if (view !== AppView.REPORT_GENERATOR) setReportToOpen(null);
          if (view !== AppView.SUMMARIZER) setSummaryToOpen(null);
          if (view !== AppView.CITATION_FINDER) setCitationToOpen(null);
      }} 
      user={user} 
      onLogout={handleLogout}
    >
      {renderView()}
    </Layout>
  );
};

export default App;