import { Router } from 'express';
import { requireDoctor } from '../middleware/auth';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import { resolveRange, ymdInTz } from '../utils/time';
import { reportQuerySchema } from '../validators';
import { buildExcel, buildSummary } from '../services/report.service';

const router = Router();
router.use(requireDoctor);

function rangeFromQuery(query: unknown, tz: string) {
  const q = reportQuerySchema.parse(query);
  const today = ymdInTz(new Date(), tz);
  const range = resolveRange(q.range, today, q.from, q.to);
  if (!range) throw new ApiError(400, 'Invalid date range (custom range must be valid, from <= to, max 366 days).');
  return { ...range, preset: q.range };
}

router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const clinic = req.clinic!;
    const { from, to, preset } = rangeFromQuery(req.query, clinic.timezone);
    res.json({ preset, timezone: clinic.timezone, ...(await buildSummary(req.doctor!._id, clinic.timezone, from, to)) });
  })
);

router.get(
  '/export',
  asyncHandler(async (req, res) => {
    const clinic = req.clinic!;
    const { from, to } = rangeFromQuery(req.query, clinic.timezone);
    const wb = await buildExcel(req.doctor!, clinic, from, to);
    const name = `smartq-report-${from}${from === to ? '' : `_to_${to}`}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    await wb.xlsx.write(res);
    res.end();
  })
);

export default router;
