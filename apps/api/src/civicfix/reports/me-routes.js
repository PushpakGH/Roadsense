// Resident-only report routes: /me/reports/*. Ownership is enforced in every query (foreign → 404).
import { requireRole } from '../auth/middleware.js';
import { asyncRoute, notFound, parseOr400 } from '../errors.js';
import { photoUpload, sendPhoto } from '../media/photos.js';
import { PHOTO_KINDS } from '../constants.js';
import { toOwnerDTO } from './projection.js';
import { createReport, editOwnReport, getOwnReport, listOwnReports, withdrawOwnReport, reopenOwnReport } from './service.js';
import { createReportSchema, editReportSchema, listReportsQuerySchema, withdrawReportSchema, reopenReportSchema } from './validation.js';

export function register(api, ctx) {
  const resident = requireRole('resident');
  const dto = report => toOwnerDTO(report, { now: ctx.now });

  api.get('/me/reports', resident, asyncRoute(async (req, res) => {
    const query = parseOr400(listReportsQuerySchema, req.query);
    const result = await listOwnReports(ctx, req.auth.user, query);
    res.json({ ...result, items: result.items.map(dto) });
  }));

  api.post('/me/reports', resident, photoUpload('photo'), asyncRoute(async (req, res) => {
    const data = parseOr400(createReportSchema, req.body || {});
    const { report, replayed } = await createReport(ctx, req.auth.user, data, req.file);
    res.status(replayed ? 200 : 201).json(dto(report));
  }));

  // GET /me/reports/nearby is registered by engagement/routes.js, which app.js loads BEFORE this module.

  api.get('/me/reports/:id', resident, asyncRoute(async (req, res) => {
    res.json(dto(await getOwnReport(ctx, req.auth.user, req.params.id)));
  }));

  api.patch('/me/reports/:id', resident, photoUpload('photo'), asyncRoute(async (req, res) => {
    const data = parseOr400(editReportSchema, req.body || {});
    res.json(dto(await editOwnReport(ctx, req.auth.user, req.params.id, data, req.file)));
  }));

  api.post('/me/reports/:id/withdraw', resident, asyncRoute(async (req, res) => {
    const data = parseOr400(withdrawReportSchema, req.body || {});
    res.json(dto(await withdrawOwnReport(ctx, req.auth.user, req.params.id, data)));
  }));

  api.get('/me/reports/:id/photos/:kind', resident, asyncRoute(async (req, res) => {
    if (!PHOTO_KINDS.includes(req.params.kind)) throw notFound();
    const report = await getOwnReport(ctx, req.auth.user, req.params.id);
    await sendPhoto(ctx, res, report.photos?.[req.params.kind]);
  }));

  api.post('/me/reports/:id/reopen', resident, asyncRoute(async (req, res) => {
    const data = parseOr400(reopenReportSchema, req.body || {});
    res.json(dto(await reopenOwnReport(ctx, req.auth.user, req.params.id, data)));
  }));
}
