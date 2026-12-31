'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { UploadCloud, Download, LogOut, ShieldCheck, AlertTriangle, Activity, FileSpreadsheet, Users } from 'lucide-react';
import type { WorkRow } from '@/lib/types';

interface Cycle { id: string; title: string; cutoff_date: string; status: string; closed_at: string | null; }
interface Sub { id: string; cycle_id: string; user_id: string; version: number; file_name: string; row_count: number; s_risk_count: number; is_latest: boolean; uploaded_at: string; }

const SAFETY_COLORS: Record<string, string> = { S: '#e11d48', A: '#f59e0b', B: '#8b5cf6', C2: '#4f46e5', C1: '#10b981' };

export default function DashboardPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [userName, setUserName] = useState('');
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState('');
  const [subs, setSubs] = useState<Sub[]>([]);
  const [rows, setRows] = useState<WorkRow[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [search, setSearch] = useState('');

  async function loadAll(cycleIdOverride?: string) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.push('/login'); return; }
    const { data: profile } = await supabase.from('profiles').select('name').eq('id', user.id).single();
    setUserName(profile?.name || user.email || '');

    const { data: cycleList } = await supabase.from('collection_cycles').select('*').order('created_at', { ascending: false });
    const list = (cycleList || []) as Cycle[];
    setCycles(list);

    const activeId = cycleIdOverride || selectedCycleId || list[0]?.id || '';
    if (!activeId) return;
    setSelectedCycleId(activeId);

    const { data: subList } = await supabase.from('submissions').select('*').eq('cycle_id', activeId).order('uploaded_at', { ascending: false });
    const sList = (subList || []) as Sub[];
    setSubs(sList);

    const latestIds = sList.filter((s) => s.is_latest).map((s) => s.id);
    if (latestIds.length) {
      const { data: rowData } = await supabase.from('submission_rows').select('*').in('submission_id', latestIds);
      setRows((rowData || []) as WorkRow[]);
    } else {
      setRows([]);
    }
  }

  useEffect(() => { loadAll(); }, []);

  async function handleFileUpload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setUploadMsg(null);
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/upload', { method: 'POST', body: fd });
    const json = await res.json();
    if (!res.ok) {
      setUploadMsg({ ok: false, text: json.error || '업로드 실패' });
    } else {
      setUploadMsg({ ok: true, text: `${json.rowCount}건 반영 완료 (v${json.version}${json.replacedPrevious ? ', 이전 제출본 대체됨' : ''})` });
      await loadAll();
    }
    setUploading(false);
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
  }

  const latestSubs = subs.filter((s) => s.is_latest);
  const replacedCount = subs.filter((s) => !s.is_latest).length;
  const sRiskCount = rows.filter((r) => (r.safety_grade || '').toUpperCase() === 'S').length;
  const noImpactCount = rows.filter((r) => (r.service_impact || '').includes('없음')).length;
  const impactCount = rows.length - noImpactCount;

  const groupCount = (key: keyof WorkRow) => {
    const m: Record<string, number> = {};
    rows.forEach((r) => { const k = r[key] || '미입력'; m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  };

  const teamData = groupCount('impact_team').map((d) => ({ ...d, name: d.name.replace('Access운용팀', '') }));
  const safetyData = groupCount('safety_grade');
  const filteredRows = rows.filter((r) => !search || `${r.author_name} ${r.work_name} ${r.bp_company} ${r.impact_team}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center"><ShieldCheck className="w-5 h-5" /></div>
            <div>
              <div className="font-bold text-slate-900 text-sm sm:text-base">UNA 작업심의 취합 허브</div>
              <div className="text-xs text-slate-500">작업심의 세부데이터 자동 취합 · 대시보드</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs sm:text-sm text-slate-700 font-medium">{userName}</span>
            <button onClick={handleLogout} className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"><LogOut className="w-4 h-4" /></button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select value={selectedCycleId} onChange={(e) => loadAll(e.target.value)} className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium">
              {cycles.map((c) => <option key={c.id} value={c.id}>{c.title} ({c.status === 'open' ? '진행 중' : '마감'})</option>)}
            </select>
            <label className="bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 px-3.5 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 cursor-pointer">
              <UploadCloud className="w-4 h-4 text-indigo-600" />
              {uploading ? '업로드 중...' : '엑셀(.xlsm/.xlsx) 업로드'}
              <input type="file" accept=".xlsm,.xlsx,.xls" className="hidden" onChange={(e) => { handleFileUpload(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
          </div>
          <a href={`/api/export?cycleId=${selectedCycleId}`} className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 self-start sm:self-auto">
            <Download className="w-4 h-4" />통합 엑셀 다운로드
          </a>
        </div>

        {uploadMsg && (
          <div className={`rounded-xl px-4 py-3 text-sm border ${uploadMsg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
            {uploadMsg.text}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white rounded-2xl p-4 border border-slate-200"><div className="flex justify-between text-xs text-slate-500"><span>제출 인원(최신)</span><Users className="w-4 h-4 text-indigo-500" /></div><div className="text-2xl font-bold mt-2">{latestSubs.length}명</div></div>
          <div className="bg-white rounded-2xl p-4 border border-slate-200"><div className="flex justify-between text-xs text-slate-500"><span>총 작업 건수</span><FileSpreadsheet className="w-4 h-4 text-emerald-500" /></div><div className="text-2xl font-bold mt-2">{rows.length}건</div><div className="text-xs text-slate-500 mt-1">대체 이력 {replacedCount}건 제외</div></div>
          <div className="bg-white rounded-2xl p-4 border border-slate-200"><div className="flex justify-between text-xs text-slate-500"><span>고위험(S등급)</span><AlertTriangle className="w-4 h-4 text-rose-500" /></div><div className="text-2xl font-bold text-rose-600 mt-2">{sRiskCount}건</div></div>
          <div className="bg-white rounded-2xl p-4 border border-slate-200"><div className="flex justify-between text-xs text-slate-500"><span>서비스 영향 작업</span><Activity className="w-4 h-4 text-amber-500" /></div><div className="text-2xl font-bold mt-2">{impactCount}건</div><div className="text-xs text-slate-500 mt-1">영향 없음 {noImpactCount}건</div></div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-200">
            <h2 className="font-semibold text-sm mb-3">작업영향팀별 작업 건수</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={teamData}><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="value" fill="#4f46e5" radius={[8, 8, 0, 0]} /></BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-slate-200">
            <h2 className="font-semibold text-sm mb-3">안전등급 분포</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart><Pie data={safetyData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={85}>
                  {safetyData.map((d) => <Cell key={d.name} fill={SAFETY_COLORS[d.name] || '#64748b'} />)}
                </Pie><Tooltip /><Legend /></PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold text-sm">통합 작업내역 ({filteredRows.length}건)</h2>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="작업명·작성자·BP 검색..." className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs w-56" />
          </div>
          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="px-3 py-2.5">작성자</th>
                  <th className="px-3 py-2.5">작업예정일</th>
                  <th className="px-3 py-2.5">안전</th>
                  <th className="px-3 py-2.5">작업영향팀</th>
                  <th className="px-3 py-2.5">서비스영향도</th>
                  <th className="px-3 py-2.5">참여BP</th>
                  <th className="px-3 py-2.5">작업명</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-medium">{r.author_name}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{r.work_date}</td>
                    <td className="px-3 py-2 font-semibold">{r.safety_grade}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{r.impact_team}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{r.service_impact}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{r.bp_company}</td>
                    <td className="px-3 py-2 max-w-md truncate" title={r.work_name}>{r.work_name}</td>
                  </tr>
                ))}
                {!filteredRows.length && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">업로드된 작업내역이 없습니다.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
