import * as XLSX from 'xlsx';
import type { WorkRow } from './types';

export const TARGET_SHEET = '작업심의 세부데이터';
export const REQUIRED_HEADERS = ['작성자명', '작업예정일', '작업시간', '작업명', '작업영향팀', '안전등급'];

function formatDateCell(val: unknown): string {
  if (!val) return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    return `${val.getFullYear()}-${String(val.getMonth() + 1).padStart(2, '0')}-${String(val.getDate()).padStart(2, '0')}`;
  }
  if (typeof val === 'number') {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  return String(val).trim().slice(0, 10);
}

export function parseWorkReviewExcel(buffer: ArrayBuffer): { sheetName: string; rows: WorkRow[] } {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = wb.SheetNames.includes(TARGET_SHEET) ? TARGET_SHEET : wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });

  // 실제 첨부 양식 기준: 4행(인덱스 3) 헤더, 5행(인덱스 4)부터 데이터
  const headerRow = (aoa[3] || []).map((h) => String(h ?? '').trim());
  const missing = REQUIRED_HEADERS.filter((col) => !headerRow.includes(col));
  if (missing.length > 0) {
    throw new Error(`'${sheetName}' 시트 4행 필수 헤더가 누락되었습니다: ${missing.join(', ')}`);
  }

  const rows: WorkRow[] = [];
  let emptyStreak = 0;
  for (let i = 4; i < aoa.length; i++) {
    const r = aoa[i] || [];
    const hasData = r.slice(0, 23).some((v) => v !== null && v !== undefined && String(v).trim() !== '');
    if (!hasData) {
      emptyStreak++;
      if (rows.length > 0 && emptyStreak > 30) break;
      continue;
    }
    emptyStreak = 0;
    const s = (idx: number) => (r[idx] === null || r[idx] === undefined ? '' : String(r[idx]).trim());
    rows.push({
      author_name: s(0),
      work_owner: s(1),
      work_date: formatDateCell(r[2]),
      work_time: s(3),
      work_field: s(4),
      work_level: s(5),
      work_name: s(6),
      target_scope: s(7),
      service_impact: s(8),
      work_detail: s(9),
      work_reason: s(10),
      owner_team: s(11),
      owner_manager: s(12),
      bp_company: s(13),
      bp_manager: s(14),
      contractor: s(15),
      final_reviewer: s(16),
      impact_team: s(17),
      sub_category: s(18),
      safety_grade: s(19),
      worker_risk: s(20),
      citizen_risk: s(21),
      work_location: s(22),
    });
  }

  if (rows.length === 0) {
    throw new Error(`'${sheetName}' 시트 5행 이후에 유효한 작업 데이터가 없습니다.`);
  }

  return { sheetName, rows };
}
