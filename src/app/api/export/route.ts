import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server';

export async function GET(req: NextRequest) {
  const supabase = createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });

  const cycleId = req.nextUrl.searchParams.get('cycleId');
  const admin = createAdminSupabase();

  let targetCycleId = cycleId;
  let cycleTitle = '취합결과';
  if (!targetCycleId) {
    const { data: openCycle } = await admin
      .from('collection_cycles')
      .select('id, title')
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();
    if (!openCycle) return NextResponse.json({ error: '회차를 찾을 수 없습니다.' }, { status: 404 });
    targetCycleId = openCycle.id;
    cycleTitle = openCycle.title;
  } else {
    const { data: c } = await admin.from('collection_cycles').select('title').eq('id', targetCycleId).single();
    if (c) cycleTitle = c.title;
  }

  // 최신본(is_latest = true)만 조회
  const { data: latestSubs } = await admin
    .from('submissions')
    .select('id, user_id, version, file_name, row_count, s_risk_count, is_latest, uploaded_at')
    .eq('cycle_id', targetCycleId);

  const latestIds = (latestSubs || []).filter((s) => s.is_latest).map((s) => s.id);
  const { data: rows } = latestIds.length
    ? await admin.from('submission_rows').select('*').in('submission_id', latestIds)
    : { data: [] };

  const exportRows = (rows || []).map((r) => ({
    작성자명: r.author_name,
    작업주관: r.work_owner,
    작업예정일: r.work_date,
    작업시간: r.work_time,
    작업분야: r.work_field,
    작업등급: r.work_level,
    작업명: r.work_name,
    전체작업대상: r.target_scope,
    서비스영향도: r.service_impact,
    상세작업사항: r.work_detail,
    작업필요사유: r.work_reason,
    작업주관팀: r.owner_team,
    작업실행담당자: r.owner_manager,
    업체명: r.bp_company,
    참여BP담당자: r.bp_manager,
    도급사: r.contractor,
    최종검토자: r.final_reviewer,
    작업영향팀: r.impact_team,
    작업세부구분: r.sub_category,
    안전등급: r.safety_grade,
    작업자안전위험요소: r.worker_risk,
    시민안전위험요소: r.citizen_risk,
    작업위치: r.work_location,
  }));

  const countMap = (key: string) => {
    const m: Record<string, number> = {};
    (rows || []).forEach((r: Record<string, string>) => {
      const k = r[key] || '미입력';
      m[k] = (m[k] || 0) + 1;
    });
    return Object.entries(m).map(([항목, 건수]) => ({ 구분: key, 항목, 건수 }));
  };

  const historyRows = (latestSubs || []).map((s) => ({
    상태: s.is_latest ? '최신본(반영)' : '대체됨(제외)',
    버전: `v${s.version}`,
    파일명: s.file_name,
    건수: s.row_count,
    S등급: s.s_risk_count,
    업로드시각: s.uploaded_at,
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(exportRows.length ? exportRows : [{ 안내: '데이터 없음' }]), '작업심의_통합데이터');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([...countMap('impact_team'), ...countMap('safety_grade'), ...countMap('bp_company')]), '요약집계');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(historyRows.length ? historyRows : [{ 안내: '이력 없음' }]), '제출이력');

  const outBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const encodedName = encodeURIComponent(`UNA_작업심의_통합_${cycleTitle}.xlsx`);

  return new NextResponse(outBuf, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodedName}`,
    },
  });
}
