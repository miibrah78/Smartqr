import { Types } from 'mongoose';
import ExcelJS from 'exceljs';
import { Booking, ClinicDoc, DoctorDoc } from '../models';
import { daysBetweenInclusive, fmtDate, fmtDuration, fmtTime, ymdInTz } from '../utils/time';

interface DayRow {
  date: string;
  total: number;
  completed: number;
  skipped: number;
  cancelled: number;
  waiting: number;
  online: number;
  walkIn: number;
  avgConsultMinutes: number | null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export async function buildSummary(doctorId: Types.ObjectId, tz: string, from: string, to: string) {
  const match = { doctorId, sessionDate: { $gte: from, $lte: to } };

  const [grouped, durations] = await Promise.all([
    Booking.aggregate<{ _id: { d: string; s: string; t: string }; n: number }>([
      { $match: match },
      { $group: { _id: { d: '$sessionDate', s: '$bookingStatus', t: '$bookingType' }, n: { $sum: 1 } } },
    ]),
    Booking.aggregate<{ _id: string; totalMs: number; n: number }>([
      {
        $match: {
          ...match,
          bookingStatus: 'completed',
          consultationStartTime: { $exists: true },
          consultationEndTime: { $exists: true },
        },
      },
      {
        $group: {
          _id: '$sessionDate',
          totalMs: { $sum: { $subtract: ['$consultationEndTime', '$consultationStartTime'] } },
          n: { $sum: 1 },
        },
      },
    ]),
  ]);

  const rows = new Map<string, DayRow>();
  for (const d of daysBetweenInclusive(from, to)) {
    rows.set(d, { date: d, total: 0, completed: 0, skipped: 0, cancelled: 0, waiting: 0, online: 0, walkIn: 0, avgConsultMinutes: null });
  }
  for (const g of grouped) {
    const r = rows.get(g._id.d);
    if (!r) continue;
    r.total += g.n;
    if (g._id.s === 'completed') r.completed += g.n;
    else if (g._id.s === 'skipped') r.skipped += g.n;
    else if (g._id.s === 'cancelled') r.cancelled += g.n;
    else r.waiting += g.n; // waiting / serving that were never finished
    if (g._id.t === 'online') r.online += g.n;
    else r.walkIn += g.n;
  }

  let totalMs = 0;
  let totalDur = 0;
  for (const d of durations) {
    const r = rows.get(d._id);
    if (r && d.n > 0) r.avgConsultMinutes = round1(d.totalMs / d.n / 60000);
    totalMs += d.totalMs;
    totalDur += d.n;
  }

  const daily = Array.from(rows.values());
  const sum = (k: keyof Pick<DayRow, 'total' | 'completed' | 'skipped' | 'cancelled' | 'waiting' | 'online' | 'walkIn'>) =>
    daily.reduce((a, r) => a + r[k], 0);

  const today = ymdInTz(new Date(), tz);
  const elapsedEnd = to < today ? to : today;
  const elapsedDays = Math.max(1, daysBetweenInclusive(from, elapsedEnd < from ? from : elapsedEnd).length);

  let busiest: { date: string; total: number } | null = null;
  for (const r of daily) if (r.total > 0 && (!busiest || r.total > busiest.total)) busiest = { date: r.date, total: r.total };

  const total = sum('total');
  return {
    range: { from, to },
    totals: {
      total,
      completed: sum('completed'),
      skipped: sum('skipped'),
      cancelled: sum('cancelled'),
      unfinished: sum('waiting'),
      online: sum('online'),
      walkIn: sum('walkIn'),
    },
    avgConsultMinutes: totalDur ? round1(totalMs / totalDur / 60000) : null,
    avgDailyPatients: round1(total / elapsedDays),
    busiestDay: busiest,
    daily,
  };
}

const STATUS_LABEL: Record<string, string> = {
  waiting: 'Waiting (not seen)',
  serving: 'In consultation',
  completed: 'Completed',
  skipped: 'Skipped',
  cancelled: 'Cancelled',
};

export async function buildExcel(doctor: DoctorDoc, clinic: ClinicDoc, from: string, to: string): Promise<ExcelJS.Workbook> {
  const tz = clinic.timezone;
  const MAX_ROWS = 50000;

  const [bookings, summary] = await Promise.all([
    Booking.find({ doctorId: doctor._id, sessionDate: { $gte: from, $lte: to } })
      .sort({ sessionDate: 1, tokenNumber: 1 })
      .limit(MAX_ROWS)
      .lean(),
    buildSummary(doctor._id, tz, from, to),
  ]);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'SmartQ';
  wb.created = new Date();
  const ws = wb.addWorksheet('Patient Report');

  const COLS = 10;
  const widths = [13, 26, 16, 14, 14, 20, 20, 20, 16, 20];
  widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));

  const navy = 'FF0F172A';
  const blue = 'FF2563EB';

  ws.mergeCells(1, 1, 1, COLS);
  const title = ws.getCell(1, 1);
  title.value = 'SmartQ - Patient Queue Report';
  title.font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } };
  title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: navy } };
  title.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(1).height = 28;

  const meta: [string, string][] = [
    ['Doctor', `${doctor.fullName} (${doctor.specialization})`],
    ['Clinic', clinic.clinicName],
    ['Period', from === to ? fmtDate(new Date(from + 'T12:00:00Z'), 'UTC') : `${fmtDate(new Date(from + 'T12:00:00Z'), 'UTC')} to ${fmtDate(new Date(to + 'T12:00:00Z'), 'UTC')}`],
    ['Generated', `${fmtDate(new Date(), tz)} ${fmtTime(new Date(), tz)} (${tz})`],
  ];
  let r = 2;
  for (const [k, v] of meta) {
    ws.getCell(r, 1).value = k;
    ws.getCell(r, 1).font = { bold: true };
    ws.mergeCells(r, 2, r, COLS);
    ws.getCell(r, 2).value = v;
    r++;
  }

  r++; // blank
  ws.getCell(r, 1).value = 'SUMMARY';
  ws.getCell(r, 1).font = { bold: true, color: { argb: blue } };
  r++;
  const t = summary.totals;
  const sumRows: [string, string | number][] = [
    ['Total patients', t.total],
    ['Completed', t.completed],
    ['Skipped', t.skipped],
    ['Cancelled', t.cancelled],
    ['Online bookings', t.online],
    ['Walk-in bookings', t.walkIn],
    ['Avg consultation (min)', summary.avgConsultMinutes ?? '-'],
  ];
  for (const [k, v] of sumRows) {
    ws.getCell(r, 1).value = k;
    ws.mergeCells(r, 1, r, 2);
    ws.getCell(r, 3).value = v;
    ws.getCell(r, 3).font = { bold: true };
    ws.getCell(r, 3).alignment = { horizontal: 'left' };
    r++;
  }

  r++; // blank
  const headerRow = r;
  const headers = [
    'Token Number',
    'Patient Name',
    'Mobile Number',
    'Booking Date',
    'Booking Time',
    'Consultation Start Time',
    'Consultation End Time',
    'Consultation Duration',
    'Booking Type',
    'Final Status',
  ];
  headers.forEach((h, i) => {
    const c = ws.getCell(headerRow, i + 1);
    c.value = h;
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: blue } };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = { bottom: { style: 'thin', color: { argb: navy } } };
  });
  ws.getRow(headerRow).height = 30;

  let rowNo = headerRow + 1;
  for (const b of bookings) {
    const dur =
      b.bookingStatus === 'completed' && b.consultationStartTime && b.consultationEndTime
        ? fmtDuration(b.consultationEndTime.getTime() - b.consultationStartTime.getTime())
        : '';
    const values = [
      b.tokenNumber,
      b.patientName,
      b.patientMobile,
      fmtDate(b.bookingTime, tz),
      fmtTime(b.bookingTime, tz),
      b.consultationStartTime ? fmtTime(b.consultationStartTime, tz) : '',
      b.consultationEndTime ? fmtTime(b.consultationEndTime, tz) : '',
      dur,
      b.bookingType === 'online' ? 'Online' : 'Walk-in',
      STATUS_LABEL[b.bookingStatus] ?? b.bookingStatus,
    ];
    values.forEach((v, i) => {
      const c = ws.getCell(rowNo, i + 1);
      c.value = v as ExcelJS.CellValue;
      c.alignment = { vertical: 'middle', horizontal: i === 1 ? 'left' : 'center' };
      if (i === 2) c.numFmt = '@'; // keep mobile numbers as text
      if (rowNo % 2 === 0) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    });
    rowNo++;
  }

  ws.getCell(rowNo + 1, 1).value = 'Total patients';
  ws.getCell(rowNo + 1, 1).font = { bold: true };
  ws.getCell(rowNo + 1, 2).value = bookings.length;
  ws.getCell(rowNo + 1, 2).font = { bold: true };
  ws.getCell(rowNo + 1, 2).alignment = { horizontal: 'left' };

  if (bookings.length > 0) {
    ws.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: headerRow + bookings.length, column: COLS } };
  }
  return wb;
}
