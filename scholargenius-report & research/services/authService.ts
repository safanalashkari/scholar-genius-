
import { dbService } from './db';
import { User } from '../types';

interface StoredUser extends User {
  passwordHash: string;
  createdAt: number;
}

interface Session {
  id: string; // 'current' for single session per browser
  username: string;
  role: 'Scholar' | 'Student' | 'Researcher';
  timestamp: number;
}

// --- Cryptographic Helpers ---

const hashPassword = async (password: string): Promise<string> => {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hash = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hash));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
};

// --- Auth API ---

export const register = async (user: User, password: string): Promise<User> => {
  // 1. Check if user already exists
  const existing = await dbService.get<StoredUser>('users', user.username);
  if (existing) {
    throw new Error('Username already taken. Please choose another.');
  }

  // 2. Hash Password
  const passwordHash = await hashPassword(password);

  // 3. Store User
  const newUser: StoredUser = {
    ...user,
    passwordHash,
    createdAt: Date.now()
  };
  
  await dbService.add('users', newUser);
  
  // 4. Auto Login after register
  await createSession(newUser);
  return user;
};

export const login = async (username: string, password: string): Promise<User> => {
  // 1. Find User
  const user = await dbService.get<StoredUser>('users', username);
  if (!user) {
    throw new Error('User not found. Please register.');
  }

  // 2. Verify Password
  const inputHash = await hashPassword(password);
  if (inputHash !== user.passwordHash) {
    throw new Error('Invalid credentials. Please try again.');
  }

  // 3. Create Session
  await createSession(user);
  return { username: user.username, role: user.role };
};

export const logout = async (): Promise<void> => {
  await dbService.delete('sessions', 'current');
};

export const getSession = async (): Promise<User | null> => {
  try {
    const session = await dbService.get<Session>('sessions', 'current');
    if (!session) return null;
    
    // Optional: Check session expiry (e.g., 7 days)
    const sevenDays = 7 * 24 * 60 * 60 * 1000;
    if (Date.now() - session.timestamp > sevenDays) {
      await logout();
      return null;
    }

    return { username: session.username, role: session.role };
  } catch (e) {
    console.error("Session check failed", e);
    return null;
  }
};

// --- Internal Helper ---

const createSession = async (user: User) => {
  const session: Session = {
    id: 'current',
    username: user.username,
    role: user.role,
    timestamp: Date.now()
  };
  await dbService.add('sessions', session);
};
