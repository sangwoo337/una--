import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabase } from '@/lib/supabase/server';
import { parseWorkReviewExcel } from '@/lib/excelParser';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const rawSubmitter = String(formData.get('submitterName') || '').trim();
    if (!file) return NextResponse.json({ error: '파일이 첨부되지 않았습니다.' }, { status: 400 });

    const buffer = await file.arrayBuffer();
    const { sheetName, rows } = parseWorkReviewExcel(buffer);
    const submitterName = rawSubmitter || rows[0]?.author_name || '미지정';

    const admin = createAdminSupabase();

    // 열려 있는 회차 조회 (없으면 자동 생성)
    let { data: openCycle } = await admin
      .from('collection_cycles')
      .select('id, title')
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!openCycle) {
      const today = new Date().toISOString().slice(0, 10);
      const { data: created } = await admin
        .from('collection_cycles')
        .insert({ title: `정기 심의 회차 (${today})`, cutoff_date: today, status: 'open' })
        .select('id, title')
        .single();
      openCycle = created;
    }
    if (!openCycle) return NextResponse.json({ error: '회차 생성 실패' }, { status: 500 });

    // 동일 회차·동일 제출자의 이전 최신본을 false 처리
    const { data: prevSubs } = await admin
      .from('submissions')
      .select('id, version, is_latest')
      .eq('cycle_id', openCycle.id)
      .eq('submitter_name', submitterName);

    const nextVersion = prevSubs && prevSubs.length > 0
      ? Math.max(...prevSubs.map((s) => s.version)) + 1
      : 1;

    await admin
      .from('submissions')
      .update({ is_latest: false })
      .eq('cycle_id', openCycle.id)
      .eq('submitter_name', submitterName)
      .eq('is_latest', true);

    const sRiskCount = rows.filter((r) => (r.safety_grade || '').toUpperCase() === 'S').length;

    const { data: newSub, error: subErr } = await admin
      .from('submissions')
      .insert({
        cycle_id: openCycle.id,
        submitter_name: submitterName,
        version: nextVersion,
        file_name: file.name,
        row_count: rows.length,
        s_risk_count: sRiskCount,
        is_latest: true,
      })
      .select('id')
      .single();

    if (subErr || !newSub) {
      return NextResponse.json(
        { error: subErr?.message || '저장 실패 (supabase/nologin_patch.sql 실행 여부를 확인하세요.)' },
        { status: 500 }
      );
    }

    const rowPayload = rows.map((r) => ({
      ...r,
      submission_id: newSub.id,
      cycle_id: openCycle!.id,
    }));

    const { error: rowsErr } = await admin.from('submission_rows').insert(rowPayload);
    if (rowsErr) return NextResponse.json({ error: rowsErr.message }, { status: 500 });

    return NextResponse.json({
      ok: true,
      submitterName,
      cycleTitle: openCycle.title,
      sheetName,
      version: nextVersion,
      rowCount: rows.length,
      sRiskCount,
      replacedPrevious: (prevSubs || []).some((s) => s.is_latest),
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '파일 처리 중 오류가 발생했습니다.' },
      { status: 400 }
    );
  }
}
