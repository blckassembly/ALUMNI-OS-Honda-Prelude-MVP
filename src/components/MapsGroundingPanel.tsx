import React, { useState } from 'react';
import { ExternalLink, MapPin, Search } from 'lucide-react';
import { ActionButton, Panel, PanelHeader, StatusLabel, SubCard } from '../design-system';
import { useSimulation } from '../context/SimulationContext';

interface GroundedPlace {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets: Array<{ content: string; uri?: string }>;
}

const QUICK_CORRIDOR_QUERIES = [
  'EV fast chargers near Bay Bridge & Embarcadero',
  "Parking garages near Fisherman's Wharf",
  'Traffic & Oakland Marathon detours near Broadway',
  'Restrooms & coffee stops near Ferry Building',
];

export const MapsGroundingPanel: React.FC = () => {
  const { scenarioDef, vehicle } = useSimulation();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answerText, setAnswerText] = useState<string | null>(null);
  const [places, setPlaces] = useState<GroundedPlace[]>([]);

  const resolveCurrentCoords = (): Promise<{ latitude: number; longitude: number }> => {
    const progress = Math.min(
      1,
      Math.max(0, vehicle.distanceTraveledMeters / Math.max(1, scenarioDef.totalLengthMeters))
    );
    // Interpolate along Oakland -> Bay Bridge -> Fisherman's Wharf corridor as fallback
    const fallbackLat = 37.8051 + (37.808 - 37.8051) * progress;
    const fallbackLng = -122.2725 + (-122.4177 - -122.2725) * progress;

    return new Promise((resolve) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        resolve({ latitude: fallbackLat, longitude: fallbackLng });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
        () => resolve({ latitude: fallbackLat, longitude: fallbackLng }),
        { timeout: 1500, maximumAge: 30000 }
      );
    });
  };

  const runGroundedSearch = async (searchText: string) => {
    const trimmed = searchText.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    setError(null);

    try {
      const coords = await resolveCurrentCoords();
      const res = await fetch('/api/maps/grounding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: trimmed,
          latitude: coords.latitude,
          longitude: coords.longitude,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Unable to query Google Maps Grounding.');
      } else {
        setAnswerText(data.text || '');
        setPlaces(Array.isArray(data.places) ? data.places : []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error calling Google Maps Grounding.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Panel className="shrink-0">
      <PanelHeader
        title="LIVE PLACES & CORRIDOR INTEL"
        right={<StatusLabel tone="cyan">GOOGLE MAPS GROUNDED</StatusLabel>}
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runGroundedSearch(query);
        }}
        className="flex items-center gap-1.5"
      >
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ask about chargers, parking, traffic along route…"
          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-alumni-surface border border-alumni-cyan/25 text-xs text-alumni-text-strong placeholder:text-alumni-text-muted focus:outline-none focus:border-alumni-cyan"
        />
        <ActionButton type="submit" size="sm" variant="primary" disabled={loading || !query.trim()}>
          <Search className="w-3.5 h-3.5" />
          {loading ? 'ASKING…' : 'ASK'}
        </ActionButton>
      </form>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {QUICK_CORRIDOR_QUERIES.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => {
              setQuery(q);
              void runGroundedSearch(q);
            }}
            className="px-2 py-1 rounded border border-alumni-cyan/25 bg-alumni-surface-elevated text-[10px] font-mono-num text-alumni-text-secondary hover:border-alumni-cyan hover:text-alumni-cyan transition-colors cursor-pointer disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {error && (
        <div className="mt-2.5 px-2.5 py-1.5 rounded border border-alumni-critical/40 bg-alumni-critical-bg text-[11px] font-mono-num text-alumni-critical-soft">
          {error}
        </div>
      )}

      {answerText && (
        <SubCard className="mt-2.5 p-2.5">
          <div className="text-xs text-alumni-text leading-relaxed whitespace-pre-line">
            {answerText}
          </div>

          {places.length > 0 && (
            <div className="mt-2.5 pt-2 border-t border-alumni-cyan/20 space-y-1.5">
              <div className="text-[10px] font-mono-num tracking-wider text-alumni-text-muted">
                VERIFIED GOOGLE MAPS SOURCES
              </div>
              {places.map((p) => (
                <div
                  key={p.uri}
                  className="p-2 rounded bg-alumni-surface border border-alumni-cyan/20 text-xs"
                >
                  <a
                    href={p.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-alumni-cyan hover:underline"
                  >
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>{p.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                  {p.reviewSnippets.map((snip, idx) => (
                    <div
                      key={`${p.uri}-snip-${idx}`}
                      className="mt-1 pl-4 text-[11px] text-alumni-text-secondary italic"
                    >
                      &ldquo;{snip.content}&rdquo;
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </SubCard>
      )}
    </Panel>
  );
};
