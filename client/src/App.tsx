import { useEffect, useState } from 'react';
import axios from 'axios';
import './controls.css';
import { SearchContainer } from './components/SearchContainer';
import { Login } from './components/Login';
import { PlaybackControls } from './components/PlaybackControls';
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
  const field = 'ab-control';
  return <main className="artistblender min-h-screen bg-black text-white p-4 md:p-8"><div className="max-w-6xl mx-auto space-y-6">
    <header className="ab-header flex flex-wrap justify-between gap-4"><div><h1 className="text-3xl font-bold">ArtistBlender</h1><p>Build a mix from your favorite artists.</p></div><div>{profile} <button className={field} onClick={() => perform(async () => { await api.post('/logout'); setAuthenticated(false); })}>Sign out</button></div></header>
    {error && <p role="alert" className="bg-red-950 p-4 rounded-lg">{error} <button onClick={() => setError('')}>Dismiss</button></p>}
    {notice && <p role="status" className="bg-green-950 p-4 rounded-lg">{notice}</p>}
    <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
      <section className="ab-builder space-y-5 rounded-2xl bg-neutral-950 p-5 border border-white/10">
        <h2 className="text-xl font-semibold">Your artists</h2>
        <SearchContainer selectedArtists={artists} onArtistsChange={next => { setArtists(next); setQueue([]); }} onShuffle={() => perform(async () => {
          const { data } = await api.post('/mix', { artists: artists.map(a => a.id), weights, count, excludeLive, excludeRemix, compilations, recent: stored('recentTracks', []) });
          setQueue(data.tracks); setPlaylistUrl(''); setNotice(data.notice || 'Your mix is ready. Review it below, then play.');
        })} isLoading={busy} showControls={!!track} />
        <div className="ab-options flex flex-wrap gap-4"><label className="ab-track-count">Tracks <input aria-label="Track count" className={field + ' w-20'} type="number" min="1" max="100" value={count} onChange={e => setCount(Number(e.target.value))} /></label>
        <label><input type="checkbox" checked={excludeLive} onChange={e => setExcludeLive(e.target.checked)} /> Exclude live</label>
        <label><input type="checkbox" checked={excludeRemix} onChange={e => setExcludeRemix(e.target.checked)} /> Exclude remixes</label>
        <label><input type="checkbox" checked={compilations} onChange={e => setCompilations(e.target.checked)} /> Include compilations</label></div>
        <p className="text-sm text-gray-400">Release filters use track titles and may miss unlabelled versions. Artist weights default to equal representation; small catalogs redistribute their remaining share.</p>
        {artists.map(a => <label key={a.id} className="flex justify-between gap-3">{a.name} weight <select className={field} value={weights[a.id] || 1} onChange={e => setWeights({ ...weights, [a.id]: Number(e.target.value) })}>{[1,2,3,4,5].map(n => <option key={n}>{n}</option>)}</select></label>)}
        <div className="ab-save flex flex-wrap gap-2"><input aria-label="Blend or playlist name" placeholder="Name your blend" maxLength={100} className={field} value={name} onChange={e => setName(e.target.value)} /><button className={field} onClick={saveBlend}>Save blend</button></div>
        <p className="text-sm text-gray-400">Saved blends and recent songs stay in this browser.</p>
        {saved.map(b => <div key={b.name} className="flex gap-3"><button className={field} onClick={() => { setName(b.name); setArtists(b.artists); setWeights(b.weights); setCount(b.count); setExcludeLive(b.excludeLive); setExcludeRemix(b.excludeRemix); setCompilations(b.compilations); setQueue([]); }}>{b.name}</button><button aria-label={'Delete ' + b.name} onClick={() => { const next = saved.filter(s => s.name !== b.name); try { localStorage.setItem('blends', JSON.stringify(next)); setSaved(next); } catch { setError('Browser storage is unavailable.'); } }}>Delete</button></div>)}
      </section>
      <aside className="ab-playback space-y-4 rounded-2xl bg-neutral-950 p-5 border border-white/10"><h2 className="text-xl">Playback</h2>
        <label className="ab-device block">Spotify device <select className={field + ' w-full'} value={device} onChange={e => setDevice(e.target.value)}><option value="">Select a device</option>{devices.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <button className={field} disabled={busy} onClick={() => perform(refreshDevices)}>Refresh devices</button>
        {!devices.length && <p>Open Spotify on your phone or computer, then refresh devices.</p>}
        {track ? <><img className="rounded-xl w-full" src={track.album_image_url} alt={'Album artwork for ' + track.track_name} /><a className="ab-track-title" href={track.track_url} target="_blank" rel="noreferrer">{track.track_name}</a><p>{track.artist_name}</p><PlaybackControls isPlaying={track.is_playing} onPlaybackAction={action => { if (!busy) void perform(async () => { await api.post('/playback/' + action, { device }); const { data } = await api.get('/current_track'); setTrack(data.show_controls ? data : null); }); }} /></> : <p>No track is playing yet.</p>}
      </aside>
    </div>
    {!!queue.length && <section className="ab-queue space-y-4"><h2 className="text-2xl">Queue preview · {queue.length} tracks</h2><div className="flex gap-3 flex-wrap"><button className={field} data-primary="true" disabled={busy || !device} onClick={() => perform(async () => {
      await api.post('/start', { device, uris: queue.map(t => t.uri) });
      try { localStorage.setItem('recentTracks', JSON.stringify([...queue.map(t => t.uri), ...stored<string[]>('recentTracks', [])].slice(0, 500))); } catch { /* Playback is independent of browser storage. */ }
      setNotice('Playing your blend.');
    })}>Play mix</button><button className={field} disabled={busy || !name.trim()} onClick={() => perform(async () => { const { data } = await api.post('/playlist', { name, uris: queue.map(t => t.uri) }); setPlaylistUrl(data.url); setNotice('Private playlist saved to Spotify.'); })}>Save as playlist</button>{playlistUrl && <a href={playlistUrl} target="_blank" rel="noreferrer">Open playlist</a>}</div>
    <ol className="space-y-2">{queue.map((t, i) => <li key={t.uri} className="flex justify-between gap-3 border-b border-white/10 py-2"><span>{i + 1}. {t.name} <span className="text-gray-400">— {t.artist}</span></span><button aria-label={'Remove ' + t.name} onClick={() => setQueue(queue.filter((_, n) => n !== i))}>Remove</button></li>)}</ol></section>}
  </div></main>;
}
