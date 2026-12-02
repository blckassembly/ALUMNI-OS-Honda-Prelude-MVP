import React, { useState } from 'react';
import { ExternalLink, MapPin, Search } from 'lucide-react';
import { ActionButton, Panel, PanelHeader, StatusLabel } from '../design-system';

interface GroundedPlace {
  title: string;
  uri: string;
  reviewSnippets: Array<{ content: string; uri?: string }>;
}

export const MapsGroundingPanel: React.FC = () => {
  const [query, setQuery] = useState('EV fast chargers or coffee stops near Embarcadero San Francisco');
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [places, setPlaces] = useState<GroundedPlace[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/gemini/maps-grounding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query.trim() }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        text?: string;
        places?: GroundedPlace[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      setAnswer(data.text ?? '');
      setPlaces(data.places ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to query corridor places.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Panel className="shrink-0">
      <PanelHeader
        title="CORRIDOR PLACES & INTEL"
        right={<StatusLabel tone="cyan">GEMINI + MAPS</StatusLabel>}
      />
      <form onSubmit={(e) => void handleQuery(e)} className="flex items-center gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ask about chargers, coffee, or traffic stops along Market / Embarcadero..."
          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white text-xs text-neutral-900 focus:outline-none focus:border-neutral-700"
        />
        <ActionButton type="submit" size="sm" variant="primary" disabled={loading}>
          <Search className="w-3.5 h-3.5" />
          {loading ? 'SEARCHING' : 'ASK'}
        </ActionButton>
      </form>

      {error && (
        <div className="mt-2 px-2.5 py-1.5 rounded bg-red-50 border border-red-200 text-[11px] font-mono-num text-red-700">
          {error}
        </div>
      )}

      {answer && (
        <div className="mt-2.5 text-xs text-neutral-700 leading-relaxed whitespace-pre-line">
          {answer}
        </div>
      )}

      {places.length > 0 && (
        <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
          {places.slice(0, 4).map((p) => (
            <a
              key={p.uri}
              href={p.uri}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-neutral-200 bg-slate-50 hover:border-cyan-600 p-2 flex items-start justify-between gap-2 transition-colors"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-xs font-semibold text-neutral-900 truncate">
                  <MapPin className="w-3 h-3 text-cyan-700 shrink-0" />
                  <span className="truncate">{p.title}</span>
                </div>
                {p.reviewSnippets[0]?.content && (
                  <p className="text-[10px] text-neutral-500 line-clamp-2 mt-0.5">
                    {p.reviewSnippets[0].content}
                  </p>
                )}
              </div>
              <ExternalLink className="w-3 h-3 text-neutral-400 shrink-0 mt-0.5" />
            </a>
          ))}
        </div>
      )}
    </Panel>
  );
};
