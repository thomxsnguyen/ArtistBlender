import { useEffect, useState } from 'react';
import axios from 'axios';
import { SearchContainer } from './components/SearchContainer';
import { Login } from './components/Login';
import { PlaybackControls } from './components/PlaybackControls';
import { AudioLines, Shuffle, Music2, MonitorSpeaker, RefreshCw, LogOut, X, ArrowUpRight, ListMusic, SlidersHorizontal } from 'lucide-react';
import './app-theme.css';
import type { Artist, Track } from './types';

const api = axios.create({ baseURL: '/api', timeout: 120000 });
type QueueTrack = { uri: string; name: string; artist: string };
type SavedBlend = { name: string; artists: Artist[]; weights: Record<string, number>; count: number; excludeLive: boolean; excludeRemix: boolean; compilations: boolean };
function stored<T,>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; }
}

export default function App() {
  const [artists, setArtists] = useState<Artist[]>([]);
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [count, setCount] = useState(25);
  const [excludeLive, setExcludeLive] = useState(false);
  const [excludeRemix, setExcludeRemix] = useState(false);
  const [compilations, setCompilations] = useState(true);
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [profile, setProfile] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [queue, setQueue] = useState<QueueTrack[]>([]);
  const [devices, setDevices] = useState<{ id: string; name: string; is_active: boolean; is_restricted: boolean }[]>([]);
  const [device, setDevice] = useState('');
  const [track, setTrack] = useState<Track | null>(null);
  const [name, setName] = useState('');
  const [saved, setSaved] = useState<SavedBlend[]>(() => stored('blends', []));
  const [playlistUrl, setPlaylistUrl] = useState('');
  function report(e: unknown) {
    if (axios.isAxiosError(e)) {
      if (e.response?.status === 401) setAuthenticated(false);
      setError(e.response?.data?.error || 'Could not reach the app. Check the connection and retry.');
    } else setError('Something went wrong. Please retry.');
  }
  async function refreshDevices() {
    const { data } = await api.get('/devices');
    const available = data.devices.filter((d: { is_restricted: boolean }) => !d.is_restricted);
    setDevices(available);
    setDevice(current => available.some((d: { id: string }) => d.id === current) ? current : (available.find((d: { is_active: boolean }) => d.is_active)?.id || available[0]?.id || ''));
  }
  useEffect(() => {
    const controller = new AbortController();
    api.get('/profile', { signal: controller.signal, timeout: 10000 }).then(({ data }) => {
      setProfile(data.display_name); setAuthenticated(true);
    }).catch(e => { if (!axios.isCancel(e)) { setAuthenticated(false); if (e.response?.status !== 401) report(e); } });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    let polling = false;
    const poll = async () => {
      if (polling || document.hidden) return;
      polling = true;
      try {
        const { data } = await api.get('/current_track', { timeout: 10000 });
        if (active) setTrack(data.show_controls ? data : null);
      } catch (e) { if (active) report(e); } finally { polling = false; }
    };
    refreshDevices().catch(report);
    void poll();
    const timer = window.setInterval(poll, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [authenticated]);
  async function perform(fn: () => Promise<void>) {
    setBusy(true); setError(''); setNotice('');
    try { await fn(); } catch (e) { report(e); } finally { setBusy(false); }
  }
  function saveBlend() {
    if (!name.trim() || !artists.length) { setError('Enter a name and select artists first.'); return; }
    const next = [...saved.filter(b => b.name !== name.trim()), { name: name.trim(), artists, weights, count, excludeLive, excludeRemix, compilations }];
    try { localStorage.setItem('blends', JSON.stringify(next)); setSaved(next); setNotice('Blend saved in this browser.'); } catch { setError('Browser storage is unavailable.'); }
  }
  if (authenticated === null) return <main className="min-h-screen bg-black text-white p-10">Connecting to ArtistBlender…</main>;
  if (!authenticated) return <><Login />{error && <p role="alert" className="fixed bottom-0 bg-red-950 text-white p-4 w-full">{error}</p>}</>;
  const generateMix = () => perform(async () => {
    const { data } = await api.post('/mix', { artists: artists.map(a => a.id), weights, count, excludeLive, excludeRemix, compilations, recent: stored('recentTracks', []) });
    setQueue(data.tracks); setPlaylistUrl(''); setNotice(data.notice || 'Your mix is ready. Review it below, then play.');
  });
  const playback = (action: 'play' | 'pause' | 'previous' | 'next') => {
    if (!busy) void perform(async () => {
      await api.post('/playback/' + action, { device });
      const { data } = await api.get('/current_track'); setTrack(data.show_controls ? data : null);
    });
  };
  const loadBlend = (b: SavedBlend) => {
    setName(b.name); setArtists(b.artists); setWeights(b.weights); setCount(b.count);
    setExcludeLive(b.excludeLive); setExcludeRemix(b.excludeRemix); setCompilations(b.compilations); setQueue([]);
  };
  return <div className="blender-app">
    <header className="app-topbar">
      <a className="brand" href="/" aria-label="ArtistBlender home"><AudioLines size={29} /><span>ArtistBlender<span className="brand-dot">.</span></span></a>
      <span className="topbar-caption">A little of everyone you love.</span>
      <div className="account"><span className="avatar">{profile.charAt(0).toUpperCase()}</span><span className="account-name">{profile}</span><button className="icon-button" aria-label="Sign out" onClick={() => perform(async () => { await api.post('/logout'); setAuthenticated(false); })}><LogOut size={17} /></button></div>
    </header>
    <div className="app-workspace">
      <main className="blend-panel" id="create-blend">
        <section className="blend-hero"><p className="eyebrow">A MIX OF YOUR OWN</p><h1>Good artists.<br /><span>Great together.</span></h1><p className="hero-description">Bring your favorites together in one simple mix.</p></section>
        <div className="blend-content">
          {error && <div role="alert" className="message message-error"><span>{error}</span><button className="icon-button" aria-label="Dismiss error" onClick={() => setError('')}><X size={18} /></button></div>}
          {notice && <div role="status" className="message message-success">{notice}</div>}
          <section className="artist-section"><div className="section-heading"><div><h2>Choose your artists</h2><p>Search and add up to 10 artists.</p></div><span className="count-pill">{artists.length} / 10</span></div>
            <SearchContainer selectedArtists={artists} onArtistsChange={next => { setArtists(next); setQueue([]); }} onShuffle={generateMix} isLoading={busy} showControls={!!track} hideGenerate />
          </section>
          <section className="mix-settings"><div className="section-heading"><h2><SlidersHorizontal size={18} /> Mix settings</h2><label className="track-count">Tracks <input aria-label="Track count" type="number" min="1" max="100" value={count} onChange={e => setCount(Number(e.target.value))} /></label></div>
            <div className="filter-options"><label><input type="checkbox" checked={excludeLive} onChange={e => setExcludeLive(e.target.checked)} /><span>Exclude live</span></label><label><input type="checkbox" checked={excludeRemix} onChange={e => setExcludeRemix(e.target.checked)} /><span>Exclude remixes</span></label><label><input type="checkbox" checked={compilations} onChange={e => setCompilations(e.target.checked)} /><span>Include compilations</span></label></div>
            {!!artists.length && <details className="weights"><summary>Artist balance <span>Equal by default</span></summary><div>{artists.map(a => <label key={a.id}>{a.name}<select aria-label={a.name + ' weight'} value={weights[a.id] || 1} onChange={e => setWeights({ ...weights, [a.id]: Number(e.target.value) })}>{[1,2,3,4,5].map(n => <option key={n} value={n}>{n}×</option>)}</select></label>)}</div></details>}
            <p className="setting-note">Filters use track titles, so some unlabelled versions may appear.</p>
          </section>
          <div className="create-actions"><button className="button button-primary" disabled={busy || !artists.length} onClick={generateMix}><Shuffle size={19} />{busy ? 'Working on it…' : 'Generate mix'}</button><span>{artists.length} artists · {count} tracks</span></div>
          <div className="save-blend"><div><h3>Keep this blend</h3><p>Save your artists and settings for later.</p></div><div className="save-fields"><input id="blend-name" aria-label="Blend or playlist name" placeholder="Name your blend" maxLength={100} value={name} onChange={e => setName(e.target.value)} /><button className="button button-outline" onClick={saveBlend}>Save blend</button></div></div>
          <section className="queue-section"><div className="section-heading"><div><h2><ListMusic size={21} /> Your mix</h2><p>{queue.length ? `${queue.length} tracks, handpicked by your choices.` : 'Your generated tracks will appear here.'}</p></div>{!!queue.length && <span className="count-pill">{queue.length} tracks</span>}</div>
            {queue.length ? <><div className="queue-actions"><button className="button button-primary" disabled={busy || !device} onClick={() => perform(async () => {
              await api.post('/start', { device, uris: queue.map(t => t.uri) });
              try { localStorage.setItem('recentTracks', JSON.stringify([...queue.map(t => t.uri), ...stored<string[]>('recentTracks', [])].slice(0, 500))); } catch { /* Playback is independent of browser storage. */ }
              setNotice('Playing your blend.');
            })}>Play mix</button><button className="button button-outline" disabled={busy || !name.trim()} onClick={() => perform(async () => { const { data } = await api.post('/playlist', { name, uris: queue.map(t => t.uri) }); setPlaylistUrl(data.url); setNotice('Private playlist saved to Spotify.'); })}>Save as playlist</button>{playlistUrl && <a className="playlist-link" href={playlistUrl} target="_blank" rel="noreferrer">Open playlist <ArrowUpRight size={16} /></a>}</div><div className="queue-table-heading"><span>#</span><span>Title</span><span /></div><ol className="queue-list">{queue.map((t, i) => <li key={t.uri}><span className="track-number">{i + 1}</span><div><strong>{t.name}</strong><small>{t.artist}</small></div><button className="icon-button" aria-label={'Remove ' + t.name} onClick={() => setQueue(queue.filter((_, n) => n !== i))}><X size={17} /></button></li>)}</ol></> : <div className="queue-empty"><ListMusic size={27} /><span>Add artists and generate a mix to see what’s next.</span></div>}
          </section>
        </div>
      </main>
      <section className="playback-section"><div className="section-heading"><h2>Playback</h2><span className="muted-label">Via Spotify</span></div><div className="playback-body"><div className="player-track">{track ? <><img src={track.album_image_url} alt="" /><div><a href={track.track_url} target="_blank" rel="noreferrer">{track.track_name}</a><p>{track.artist_name}</p></div></> : <><span className="player-placeholder"><Music2 size={23} /></span><div><strong>Nothing playing yet</strong><p>Generate a mix, then press play.</p></div></>}</div><PlaybackControls isPlaying={!!track?.is_playing} onPlaybackAction={playback} disabled={busy || !track} /></div>
      <div className="device-row"><MonitorSpeaker size={17} /><select aria-label="Spotify playback device" value={device} onChange={e => setDevice(e.target.value)}><option value="">Select a device</option>{devices.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select><button className="icon-button" aria-label="Refresh devices" disabled={busy} onClick={() => perform(refreshDevices)}><RefreshCw size={16} /></button></div>{!devices.length && <p className="setting-note">Open Spotify on a device, then refresh.</p>}</section>
      <section className="saved-section"><div className="section-heading"><h2>Saved blends</h2><span className="count-pill">{saved.length}</span></div>
        {saved.length ? <div className="saved-list">{saved.map(b => <div className="saved-row" key={b.name}><button className="saved-open" onClick={() => loadBlend(b)}><span className="saved-art"><AudioLines size={22} /></span><span><strong>{b.name}</strong><small>Blend · {b.artists.length} artists</small></span></button><button className="icon-button delete-blend" aria-label={'Delete ' + b.name} onClick={() => { const next = saved.filter(s => s.name !== b.name); try { localStorage.setItem('blends', JSON.stringify(next)); setSaved(next); } catch { setError('Browser storage is unavailable.'); } }}><X size={15} /></button></div>)}</div> : <p className="saved-empty">Save a combination of artists to find it here next time.</p>}
      </section>
    </div>
  </div>;
}
