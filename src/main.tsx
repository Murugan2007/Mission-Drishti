import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AuthGate, AuthProvider } from './hooks/useAuth.tsx';
import { validateSeed } from './data/schemas';
import { assignments, detections, gcps, teams, zones } from './data/seed';
import './index.css';

const problems = validateSeed({ detections, zones, teams, assignments, gcps });
if (problems.length) console.warn('Seed data failed validation:', problems);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider><AuthGate><App /></AuthGate></AuthProvider>
  </StrictMode>
);
