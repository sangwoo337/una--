import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabase } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const admin = createAdminSupabase();
    const requestedCycleId = req.nextUrl.searchParams.get('cycleId');

    const { data: cycles, error: cErr } = await admin
      .from('collection_cycles')
      .select('id, title, cutoff_date, status, closed_at')
      .order('created_at', { ascending: false });

    if (cErr) return NextResponse.json({ error: cErr.message }, { status: 500 });

    const list = cycles || [];
    const activeCycleId = requestedCycleId || list[0]?.id || '';
    if (!activeCycleId) {
      return NextResponse.json({ cycles: [], activeCycleId: '', submissions: [], rows: [] });
    }

    const { data: subs } = await admin
      .from('submissions')
      .select('id, cycle_id, submitter_name, version, file_name, row_count, s_risk_count, is_latest, uploaded_at')
      .eq('cycle_id', activeCycleId)
      .order('uploaded_at', { ascending: false });

    const sList = subs || [];
    const latestIds = sList.filter((s) => s.is_latest).map((s) => s.id);
    const { data: rows } = latestIds.length
      ? await admin.from('submission_rows').select('*').in('submission_id', latestIds)
      : { data: [] };

    return NextResponse.json({
      cycles: list,
      activeCycleId,
      submissions: sList,
      rows: rows || [],
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '조회 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
