import { useRef, useState } from 'react';
import { CircleAlert, FileUp, Navigation, Radio, ShieldCheck } from 'lucide-react';
import { StatusChip } from '@/components/shared';
import { parseCSV, parseGeoJSON } from '@/lib/exporters';
import { addLog, isCustomData, replaceDetections, resetDetections, useDataVersion } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import type { Detection } from '@/types';

const MAX = 5_000_000;
export function UploadView() {
  useDataVersion();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState('');
  const [data, setData] = useState<Detection[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [over, setOver] = useState(false);

  const read = async (f: File | undefined) => {
    if (!f) return;
    setFile(f.name); setData(null); setErrors([]);
    if (!/\.(csv|geojson|json)$/i.test(f.name)) return setErrors(['Please choose a .geojson, .json or .csv file.']);
    if (f.size > MAX) return setErrors(['That file is larger than 5 MB. Split it into smaller files.']);
    const r = /\.csv$/i.test(f.name) ? parseCSV(await f.text()) : parseGeoJSON(await f.text());
    if (r.errors.length) setErrors(r.errors); else if (!r.data.length) setErrors(['The file has no detections.']); else setData(r.data);
  };
  const load = () => { if (!data) return; replaceDetections(data); addLog('Operator', `Loaded ${data.length} detections from ${file}`); void supabase?.from('audit_events').insert({ incident_id: 'velachery-flood-sim', actor: 'operator', action: 'Data uploaded', detail: `${data.length} detections` }); };
  const custom = isCustomData();

  return <div className="special-screen" id="main"><div className="special-heading"><div><div className="eyebrow">DATA INTAKE · VALIDATED AT LOAD</div><h1>Bring your own evidence</h1><p>Load GeoJSON or CSV detections and validate them against the Mission Drishti contract.</p></div><StatusChip tone={custom ? 'green' : 'cyan'}>{custom ? 'Custom data active' : 'Seeded data active'}</StatusChip></div>
    <div className="upload-layout"><div className="upload-card">
      <div className={`drop-zone ${data ? 'uploaded' : ''} ${over ? 'drag-over' : ''}`} role="button" tabIndex={0} onClick={() => input.current?.click()} onKeyDown={(e) => e.key === 'Enter' && input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void read(e.dataTransfer.files[0]); }}>
        <input ref={input} type="file" accept=".geojson,.json,.csv" hidden onChange={(e) => void read(e.target.files?.[0])} />
        <div className="upload-icon">{data ? <ShieldCheck size={23} /> : errors.length ? <CircleAlert size={23} /> : <FileUp size={23} />}</div>
        <strong>{data ? `${file} validated` : errors.length ? `${file} needs fixing` : 'Drop a GeoJSON or CSV here'}</strong>
        <span>{data ? `${data.length} records · 0 errors · ready to load` : errors.length ? `${errors.length} issue${errors.length > 1 ? 's' : ''} found` : 'or click to browse · max 5 MB'}</span>
      </div>
      <div className="upload-actions"><button className="primary-button" disabled={!data} onClick={load}>Load {data ? data.length : ''} detections on map</button>{custom && <button className="secondary-button" onClick={() => { resetDetections(); addLog('Operator', 'Restored seeded scenario'); }}>Restore seeded data</button>}</div>
      <div className="validation-list"><div className="eyebrow">{errors.length ? 'WHAT TO FIX' : 'CONTRACT CHECKS'}</div>
        {errors.map((e) => <div key={e}><CircleAlert size={14} />{e}<span>FIX</span></div>)}
        {!errors.length && ['Coordinates are in range', 'Required detection fields are present', 'Confidence and timestamp values are valid', 'Spreadsheet formulas are neutralised on export'].map((c) => <div key={c}><ShieldCheck size={14} />{c}<span>{data ? 'PASS' : '—'}</span></div>)}</div>
    </div>
    <div className="settings-card"><div className="eyebrow">BACKEND CONNECTION</div><h3>Connect a live source</h3><p>Optional. Leave empty to use the seeded Velachery scenario for demos and rehearsals.</p><label>Backend URL <span>OPTIONAL</span></label><div className="backend-input"><Navigation size={14} /><input placeholder="https://your-service.example/api" /><StatusChip tone="slate">Not connected</StatusChip></div><div className="settings-row"><span><ShieldCheck size={14} />Input validation enabled</span><button className="toggle on"><i /></button></div><div className="settings-row"><span><Radio size={14} />Offline fallback enabled</span><button className="toggle on"><i /></button></div></div></div></div>;
}
