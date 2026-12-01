import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, Database, KeyRound } from 'lucide-react';

const ENV_TEMPLATE = `VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789
VITE_FIREBASE_APP_ID=1:123456789:web:abcdef`;

export const FirebaseSetupGuide: React.FC = () => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(ENV_TEMPLATE).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-navy flex items-center justify-center p-4">
      <div className="max-w-xl w-full glass-card rounded-2xl p-6 sm:p-8 shadow-card space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-gold/15 border border-gold/30 flex items-center justify-center text-gold">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-cream">ND-Sales Firebase Setup Required</h1>
            <p className="text-sm text-dim">
              Connect your free Firebase Spark project to activate live multi-device sync
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-4 flex gap-3 text-sm text-amber-200">
          <AlertTriangle className="w-5 h-5 shrink-0 text-gold mt-0.5" />
          <p>
            Firebase environment variables (<code className="font-mono text-gold2">VITE_FIREBASE_*</code>) are not configured yet. Follow these quick steps:
          </p>
        </div>

        <ol className="space-y-3 text-sm text-cream/90 list-decimal list-inside">
          <li>
            Create a free project on{' '}
            <span className="text-gold font-medium">console.firebase.google.com</span> (Spark Plan — Rs. 0).
          </li>
          <li>
            Enable <span className="text-gold font-medium">Authentication → Email/Password</span>.
          </li>
          <li>
            Create <span className="text-gold font-medium">Cloud Firestore</span> database and publish the rules from{' '}
            <code className="font-mono text-xs bg-white/10 px-1.5 py-0.5 rounded">firestore.rules</code>.
          </li>
          <li>
            Register a Web App in Firebase Project Settings, copy the config values into{' '}
            <code className="font-mono text-xs bg-white/10 px-1.5 py-0.5 rounded">.env</code> locally (or Vercel Environment Variables).
          </li>
        </ol>

        <div className="rounded-xl bg-[#040b16] border border-white/10 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-mono text-dim flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-gold" /> .env Template
            </span>
            <button
              onClick={handleCopy}
              className="text-xs px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-cream flex items-center gap-1.5 transition"
            >
              {copied ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> Copy
                </>
              )}
            </button>
          </div>
          <pre className="text-xs font-mono text-gold2/90 overflow-x-auto leading-relaxed">
            {ENV_TEMPLATE}
          </pre>
        </div>
      </div>
    </div>
  );
};
