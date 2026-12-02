/**
 * Public API routes: GET /reports, GET /reports/:publicId, GET /reports/:publicId/photos/:kind, GET /city-pulse
 * No auth required; authenticated users get the same public answer.
 * Visibility rule: public.eligible === true && status !== 'withdrawn'
 */
import { asyncRoute, badRequest, notFound, parseOr400 } from '../errors.js';
import { sendPhoto } from '../media/photos.js';
import { toPublicDTO } from '../reports/projection.js';
import { looksLikeContact } from '../reports/screening.js';
import { PHOTO_KINDS } from '../constants.js';
import { getCityPulse } from './city-pulse.js';
import { isPublicVisible } from './visibility.js';
import { publicListNonTerminalQuerySchema as publicListQuerySchema } from './validation.js';

export async function register(api, ctx) {
  /**
   * GET /reports
   * Public list of visible reports with optional search, category, status filters.
   * Query: q (≤100 chars; contact-shaped → 0 results), category, status, page, pageSize (max 50)
   * Response: {items, page, pageSize, total}
   * Items are list-summary DTOs (no timeline/resolution)
   */
  api.get('/reports', asyncRoute(async (req, res) => {
    const query = parseOr400(publicListQuerySchema, req.query);

    // Escape regex input: reject if longer than limit or looks like contact
    if (query.q && query.q.length > 100) throw badRequest('Search query too long.', { q: 'TOO_LONG' });
    if (query.q && looksLikeContact(query.q)) {
      // Contact-shaped query returns total 0
      res.json({ items: [], page: 1, pageSize: query.pageSize, total: 0 });
      return;
    }

    // Build filter: public.eligible true, status not withdrawn, optionally filter by category/status/search
    const filter = {
      'public.eligible': true,
      status: { $ne: 'withdrawn' }
    };

    if (query.category) filter.category = query.category;
    if (query.status) filter.status = query.status;

    // Add regex search on public.searchText if q provided
    if (query.q) {
      try {
        const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        filter['public.searchText'] = new RegExp(escaped, 'i');
      } catch (err) {
        throw badRequest('Invalid search query.', { q: 'INVALID' });
      }
    }

    // Count total and fetch paginated items
    const [items, total] = await Promise.all([
      ctx.models.Report.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .lean(),
      ctx.models.Report.countDocuments(filter)
    ]);

    // Convert to list DTOs (without timeline/resolution)
    const listItems = items.map(report => {
      const dto = toPublicDTO(report, { detail: false });
      // Remove timeline and resolution from list items
      if (dto) {
        delete dto.timeline;
        delete dto.resolution;
      }
      return dto;
    }).filter(Boolean); // Filter out null DTOs (shouldn't happen in public, but be safe)

    res.json({ items: listItems, page: query.page, pageSize: query.pageSize, total });
  }));

  /**
   * GET /reports/:publicId
   * Full public detail for a single report with timeline and resolution.
   * Response: full public DTO or 404 if not visible/unknown
   */
  api.get('/reports/:publicId', asyncRoute(async (req, res) => {
    const report = await ctx.models.Report.findOne({ publicId: req.params.publicId }).lean();

    if (!report || !isPublicVisible(report)) throw notFound();

    const dto = toPublicDTO(report, { detail: true });
    if (!dto) throw notFound();

    res.json(dto);
  }));

  /**
   * GET /reports/:publicId/photos/:kind
   * Serve a public photo if visible, publishable, and exists.
   * kind: 'original' always, 'after' only if status resolved.
   * Response: image with nosniff, no-store; or 404
   */
  api.get('/reports/:publicId/photos/:kind', asyncRoute(async (req, res) => {
    const { publicId, kind } = req.params;

    if (!PHOTO_KINDS.includes(kind)) throw notFound();

    const report = await ctx.models.Report.findOne({ publicId }).lean();

    if (!report || !isPublicVisible(report)) throw notFound();

    const photo = report.photos?.[kind];
    if (!photo || !photo.publishable) throw notFound();

    // After-photo only available if resolved
    if (kind === 'after' && report.status !== 'resolved') throw notFound();

    await sendPhoto(ctx, res, photo);
  }));

  /**
   * GET /city-pulse
   * Public weekly metrics and bounded pin/gallery collections.
   * Response: {timezone, week, metrics, pins, pinsTotal, gallery, generatedAt}
   * Metrics computed over all visible reports (independent of pin/gallery limits).
   */
  api.get('/city-pulse', asyncRoute(async (req, res) => {
    const data = await getCityPulse(ctx);
    res.json(data);
  }));
}
