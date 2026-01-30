
import React, { useState } from 'react';
import { Shield, Lock, User as UserIcon, AlertCircle } from 'lucide-react';
import { User } from '../types';
import { login, register } from '../services/authService';

interface AuthProps {
  onLogin: (user: User) => void;
}

const Auth: React.FC<AuthProps> = ({ onLogin }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'Student' | 'Scholar' | 'Researcher'>('Scholar');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) {
      setError("Please fill in all fields");
      return;
    }
    
    setLoading(true);
    setError('');

    try {
      let user: User;
      if (isLogin) {
        user = await login(username, password);
      } else {
        user = await register({ username, role }, password);
      }
      onLogin(user);
    } catch (err: any) {
      setError(err.message || "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = () => {
    setIsLogin(!isLogin);
    setError('');
    setPassword('');
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-royal-900 to-slate-900 p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-fade-in-up">
        <div className="p-8 bg-royal-light text-center border-b border-slate-100">
          <Shield className="w-12 h-12 text-royal-900 mx-auto mb-4" />
          <h1 className="text-3xl font-serif font-bold text-royal-900">ScholarGenius</h1>
          <p className="text-slate-500 mt-2 text-sm uppercase tracking-wide">Enter the Realm of Knowledge</p>
        </div>
        
        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          {error && (
            <div className="bg-red-50 text-red-600 p-3 rounded-lg flex items-center gap-2 text-sm border border-red-100">
              <AlertCircle className="w-4 h-4" />
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Username</label>
            <div className="relative">
              <UserIcon className="absolute left-3 top-3.5 w-5 h-5 text-slate-400" />
              <input 
                type="text" 
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full pl-10 pr-4 py-3 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-royal-gold transition bg-slate-50 focus:bg-white"
                placeholder="Dr. Smith"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Password</label>
            <div className="relative">
              <Lock className="absolute left-3 top-3.5 w-5 h-5 text-slate-400" />
              <input 
                type="password" 
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-4 py-3 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-royal-gold transition bg-slate-50 focus:bg-white"
                placeholder="••••••••"
              />
            </div>
          </div>

          {!isLogin && (
             <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Academic Role</label>
              <select 
                value={role}
                onChange={(e: any) => setRole(e.target.value)}
                className="w-full p-3 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-royal-gold transition bg-slate-50"
              >
                <option value="Student">Student</option>
                <option value="Scholar">PhD Scholar</option>
                <option value="Researcher">Researcher</option>
              </select>
            </div>
          )}

          <button 
            type="submit" 
            disabled={loading}
            className="w-full py-4 bg-royal-900 text-white font-bold rounded-lg shadow-lg hover:bg-royal-800 transition transform hover:-translate-y-0.5 disabled:opacity-70 disabled:transform-none"
          >
            {loading ? 'Authenticating...' : (isLogin ? 'Access Suite' : 'Create Credentials')}
          </button>

          <div className="text-center">
            <button 
              type="button"
              onClick={toggleMode}
              className="text-sm text-royal-900 hover:text-amber-600 font-medium transition"
            >
              {isLogin ? "New Scholar? Register Account" : "Already have credentials? Login"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Auth;
