import { NextRequest, NextResponse } from 'next/server';
import { createAdminSupabase } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return closeAndOpen();
}

export async function POST() {
  return closeAndOpen();
}

async function closeAndOpen() {
  const admin = createAdminSupabase();
  const { data: openCycle } = await admin
    .from('collection_cycles')
    .select('id, title, schedule_id')
    .eq('status', 'open')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (openCycle) {
    await admin
      .from('collection_cycles')
      .update({ status: 'closed', closed_at: new Date().toISOString() })
      .eq('id', openCycle.id);
  }

  const nextDate = new Date();
  nextDate.setDate(nextDate.getDate() + 7);
  const dateStr = nextDate.toISOString().slice(0, 10);

  const { data: nextCycle } = await admin
    .from('collection_cycles')
    .insert({
      schedule_id: openCycle?.schedule_id || null,
      title: `정기 심의 회차 (${dateStr} 마감)`,
      cutoff_date: dateStr,
      status: 'open',
    })
    .select('id, title')
    .single();

  return NextResponse.json({
    ok: true,
    closedCycle: openCycle?.title || null,
    openedCycle: nextCycle?.title || null,
  });
}
