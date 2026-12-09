import { Router } from 'express';
import { requireDoctor } from '../middleware/auth';
import { asyncHandler } from '../utils/asyncHandler';
import { getPatientDetail, listPatients } from '../services/patient.service';

const router = Router();
router.use(requireDoctor);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
    res.json(await listPatients(req.doctor!._id, search, page));
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    res.json(await getPatientDetail(req.doctor!._id, String(req.params.id)));
  })
);

export default router;
