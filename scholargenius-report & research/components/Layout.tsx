

import React from 'react';
import { BookOpen, FileText, Search, LogOut, User as UserIcon, Shield, BarChart3, ScanEye } from 'lucide-react';
import { AppView, User } from '../types';

interface LayoutProps {
  currentView: AppView;
  onChangeView: (view: AppView) => void;
  user: User | null;
  onLogout: () => void;
  children: React.ReactNode;
}

const Layout: React.FC<LayoutProps> = ({ currentView, onChangeView, user, onLogout, children }) => {
  const menuItems = [
    { id: AppView.ANALYTICS, label: 'Research Analytics', icon: BarChart3 },
    { id: AppView.REPORT_GENERATOR, label: 'Report Generator', icon: FileText },
    { id: AppView.PLAGIARISM_CHECKER, label: 'Plagiarism Detector', icon: ScanEye },
    { id: AppView.SUMMARIZER, label: 'Journal Summarizer', icon: BookOpen },
    { id: AppView.CITATION_FINDER, label: 'Citation Finder', icon: Search },
  ];

  return (
    <div className="flex h-screen bg-slate-50 font-sans overflow-hidden">
      {/* Sidebar */}
      <aside className="w-72 bg-royal-900 text-white flex flex-col shadow-2xl relative z-10">
        <div className="p-8 border-b border-royal-800">
          <div className="flex items-center gap-3">
            <Shield className="w-8 h-8 text-royal-gold" />
            <h1 className="text-2xl font-serif font-bold text-royal-gold tracking-wide">ScholarGenius</h1>
          </div>
          <p className="text-xs text-slate-400 mt-2 uppercase tracking-widest">Premium Research Suite</p>
        </div>

        <nav className="flex-1 py-8 px-4 space-y-2">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => onChangeView(item.id)}
              className={`w-full flex items-center gap-4 px-6 py-4 rounded-xl transition-all duration-300 group ${
                currentView === item.id
                  ? 'bg-royal-gold text-royal-900 shadow-lg font-bold'
                  : 'text-slate-300 hover:bg-royal-800 hover:text-white'
              }`}
            >
              <item.icon className={`w-5 h-5 ${currentView === item.id ? 'text-royal-900' : 'text-royal-gold'}`} />
              <span className="font-medium tracking-wide">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-6 border-t border-royal-800 bg-royal-900/50">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-royal-800 border-2 border-royal-gold flex items-center justify-center">
              <UserIcon className="w-5 h-5 text-royal-gold" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">{user?.username || 'Guest'}</p>
              <p className="text-xs text-royal-gold">{user?.role || 'Visitor'}</p>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 py-2 text-sm text-slate-400 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto relative">
        <div className="absolute top-0 left-0 w-full h-64 bg-gradient-to-b from-slate-200 to-transparent pointer-events-none" />
        <div className="container mx-auto p-8 md:p-12 relative z-0">
          {children}
        </div>
      </main>
    </div>
  );
};

export default Layout;