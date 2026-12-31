import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase, createAdminSupabase } from '@/lib/supabase/server';
import { parseWorkReviewExcel } from '@/lib/excelParser';

export async function POST(req: NextRequest) {
  try {
    const supabase = createServerSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    if (!file) return NextResponse.json({ error: '파일이 첨부되지 않았습니다.' }, { status: 400 });

    const buffer = await file.arrayBuffer();
    const { sheetName, rows } = parseWorkReviewExcel(buffer);
    const admin = createAdminSupabase();

    // 현재 열려 있는 회차 조회
    const { data: openCycle, error: cycleErr } = await admin
      .from('collection_cycles')
      .select('id, title')
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (cycleErr || !openCycle) {
      return NextResponse.json({ error: '현재 열려 있는 취합 회차가 없습니다.' }, { status: 400 });
    }

    // 기존 제출 건 확인 -> 이전 최신본은 is_latest = false 처리
    const { data: prevSubs } = await admin
      .from('submissions')
      .select('id, version, is_latest')
      .eq('cycle_id', openCycle.id)
      .eq('user_id', user.id);

    const nextVersion = prevSubs && prevSubs.length > 0
      ? Math.max(...prevSubs.map((s) => s.version)) + 1
      : 1;

    await admin
      .from('submissions')
      .update({ is_latest: false })
      .eq('cycle_id', openCycle.id)
      .eq('user_id', user.id)
      .eq('is_latest', true);

    const sRiskCount = rows.filter((r) => (r.safety_grade || '').toUpperCase() === 'S').length;

    const { data: newSub, error: subErr } = await admin
      .from('submissions')
      .insert({
        cycle_id: openCycle.id,
        user_id: user.id,
        version: nextVersion,
        file_name: file.name,
        row_count: rows.length,
        s_risk_count: sRiskCount,
        is_latest: true,
      })
      .select('id')
      .single();

    if (subErr || !newSub) {
      return NextResponse.json({ error: subErr?.message || '제출 저장 실패' }, { status: 500 });
    }

    const rowPayload = rows.map((r) => ({
      ...r,
      submission_id: newSub.id,
      cycle_id: openCycle.id,
    }));

    const { error: rowsErr } = await admin.from('submission_rows').insert(rowPayload);
    if (rowsErr) return NextResponse.json({ error: rowsErr.message }, { status: 500 });

    return NextResponse.json({
      ok: true,
      cycleTitle: openCycle.title,
      sheetName,
      version: nextVersion,
      rowCount: rows.length,
      sRiskCount,
      replacedPrevious: (prevSubs || []).some((s) => s.is_latest),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : '파일 처리 중 오류가 발생했습니다.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
