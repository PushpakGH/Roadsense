import {z} from 'zod';
// Officer report routes. Assigned work queue, notes, and resolution.
import { requireRole } from '../auth/middleware.js';
import { asyncRoute, notFound, parseOr400 } from '../errors.js';
import { photoUpload, sendPhoto } from '../media/photos.js';
import { PHOTO_KINDS } from '../constants.js';
import {
  moderatePublication,
  listActiveOfficers,
  listOfficerReports,
  getOfficerReport,
  assignReport,
  startReport,
  addNote,
  resolveReport,
  officerSummaryDTO,
  officerDetailDTO,
  displayNames
} from './service.js';
import {
  listReportsQuerySchema,
  assignSchema,
  startSchema,
  noteSchema,
  resolveSchema
} from './validation.js';

export async function register(api, ctx) {
  const officer = requireRole('officer');

  // GET /officer/officers — list active officers
  api.get('/officer/officers', officer, asyncRoute(async (req, res) => {
    const items = await listActiveOfficers(ctx);
    res.json({ items });
  }));

  // GET /officer/reports — list reports with filtering and priority sorting
  api.get('/officer/reports', officer, asyncRoute(async (req, res) => {
    const query = parseOr400(listReportsQuerySchema, req.query);
    const result = await listOfficerReports(ctx, req.auth.user, query);
    const now = ctx.now();
    const names = await displayNames(ctx, result.items.map(item => item.assigneeId));
    res.json({ ...result, items: result.items.map(item => officerSummaryDTO(item, now, names)) });
  }));

  // GET /officer/reports/:id — detailed report view
  api.get('/officer/reports/:id', officer, asyncRoute(async (req, res) => {
    const report = await getOfficerReport(ctx, req.auth.user, req.params.id);
    const dto = await officerDetailDTO(ctx, report, req.auth.user);
    res.json(dto);
  }));

  // POST /officer/reports/:id/assign — assign report to an officer
  api.post('/officer/reports/:id/assign', officer, asyncRoute(async (req, res) => {
    const data = parseOr400(assignSchema, req.body || {});
    const report = await assignReport(ctx, req.auth.user, req.params.id, data);
    const dto = await officerDetailDTO(ctx, report, req.auth.user);
    res.json(dto);
  }));

  // POST /officer/reports/:id/start — start working on assigned report
  api.post('/officer/reports/:id/start', officer, asyncRoute(async (req, res) => {
    const data = parseOr400(startSchema, req.body || {});
    const report = await startReport(ctx, req.auth.user, req.params.id, data);
    const dto = await officerDetailDTO(ctx, report, req.auth.user);
    res.json(dto);
  }));

  // POST /officer/reports/:id/notes — add a note to a report
  api.post('/officer/reports/:id/notes', officer, asyncRoute(async (req, res) => {
    const data = parseOr400(noteSchema, req.body || {});
    const report = await addNote(ctx, req.auth.user, req.params.id, data);
    const dto = await officerDetailDTO(ctx, report, req.auth.user);
    res.json(dto);
  }));

  // POST /officer/reports/:id/resolve — resolve with note and optional after-photo
  api.post('/officer/reports/:id/resolve', officer, photoUpload('photo'), asyncRoute(async (req, res) => {
    const data = parseOr400(resolveSchema, req.body || {});
    const report = await resolveReport(ctx, req.auth.user, req.params.id, data, req.file);
    const dto = await officerDetailDTO(ctx, report, req.auth.user);
    res.json(dto);
  }));

  api.post('/officer/reports/:id/publication', officer, asyncRoute(async(req,res) => {
    const body = parseOr400(z.object({version:z.number().int().positive(),hidden:z.boolean(),reason:z.string().trim().min(10).max(2000)}).strict(),req.body || {});
    const report = await moderatePublication(ctx,req.auth.user,req.params.id,body);
    res.json(await officerDetailDTO(ctx,report,req.auth.user));
  }));

  // GET /officer/reports/:id/photos/:kind — serve photo (original or after)
  api.get('/officer/reports/:id/photos/:kind', officer, asyncRoute(async (req, res) => {
    if (!PHOTO_KINDS.includes(req.params.kind)) throw notFound();
    const report = await getOfficerReport(ctx, req.auth.user, req.params.id);
    await sendPhoto(ctx, res, report.photos?.[req.params.kind]);
  }));
}
