/**
 * Deterministic demo data seeding.
 * seedDemo({models, media, config, now, password}) returns counts by status/category.
 * Uses a seeded PRNG for deterministic output relative to 'now'.
 */
import { randomUUID } from 'node:crypto';
import { hashPassword } from '../../auth.js';
import { buildPublicProjection } from '../reports/projection.js';
import { stagePhoto } from '../media/photos.js';
import { CATEGORIES, STATUSES, OPEN_STATUSES, TERMINAL_STATUSES, SLA } from '../constants.js';
import { cellFor, cellCenter } from '../insights/grid.js';

// Mulberry32 seeded PRNG: simple, deterministic, fast
function mulberry32(a) {
  return function() {
    var t = a += 0x6D2B79F5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Generate synthetic JPEG image with shape (blue box)
async function generateDemoImage(seed) {
  const sharp = (await import('sharp')).default;
  const rng = mulberry32(seed);
  const width = 100 + Math.floor(rng() * 50);
  const height = 100 + Math.floor(rng() * 50);
  const r = Math.floor(rng() * 150);
  const g = Math.floor(rng() * 150);
  const b = 150 + Math.floor(rng() * 105);
  
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r, g, b }
    }
  }).jpeg().toBuffer();
}

/**
 * Seed deterministic demo data.
 * @param {object} opts - {models, media, config, now, password}
 * @returns {Promise<{reports: {submitted:n, assigned:n, ...}, categories: {...}, residents:n, officers:n}>}
 */
export async function seedDemo({ models, media, config, now, password }) {
  const { User, Report } = models;
  const rng = mulberry32(42); // Fixed seed for determinism
  
  const startOfToday = new Date(now());
  startOfToday.setUTCHours(0, 0, 0, 0);
  
  // Create 2 residents
  const resident1PH = await hashPassword(password);
  const resident1 = await User.create({
    email: 'resident1@demo.local',
    displayName: 'Demo Resident A',
    phone: '+91-98765-43210',
    passwordHash: resident1PH,
    role: 'resident',
    active: true
  });
  
  const resident2PH = await hashPassword(password);
  const resident2 = await User.create({
    email: 'resident2@demo.local',
    displayName: 'Demo Resident B',
    phone: '+91-98765-43211',
    passwordHash: resident2PH,
    role: 'resident',
    active: true
  });
  
  // Create 2 officers
  const officer1PH = await hashPassword(password);
  const officer1 = await User.create({
    email: 'officer1@demo.local',
    displayName: 'Officer Alice',
    phone: '+91-98765-00001',
    passwordHash: officer1PH,
    role: 'officer',
    active: true
  });
  
  const officer2PH = await hashPassword(password);
  const officer2 = await User.create({
    email: 'officer2@demo.local',
    displayName: 'Officer Bob',
    phone: '+91-98765-00002',
    passwordHash: officer2PH,
    role: 'officer',
    active: true
  });
  
  // Create 80 reports distributed across 8 weeks, all 4 categories, all 5 statuses
  const reports = [];
  const eightWeeksMs = 8 * 7 * 24 * 3600 * 1000;
  const eightWeeksAgo = new Date(startOfToday.getTime() - eightWeeksMs);
  
  const categoryArray = Array.from(CATEGORIES);
  const statuses = ['submitted', 'assigned', 'in_progress', 'resolved', 'withdrawn'];
  
  // Mumbai-ish region for clustering
  const clusters = [
    { lat: 19.0760, lng: 72.8777 }, // South Mumbai
    { lat: 19.1136, lng: 72.8697 }, // Central Mumbai
    { lat: 19.1333, lng: 72.9167 }  // North Mumbai
  ];
  
  let reportIdx = 0;
  for (let i = 0; i < 80; i++) {
    const category = categoryArray[i % 4];
    const status = statuses[i % 5];
    
    // Week index: spread across 8 weeks
    const week = Math.floor(i / 10) % 8;
    const dayInWeek = Math.floor(rng() * 7);
    const hourInDay = Math.floor(rng() * 24);
    const createdAt = new Date(eightWeeksAgo.getTime() + (week * 7 * 24 * 3600 * 1000) + (dayInWeek * 24 * 3600 * 1000) + (hourInDay * 3600 * 1000));
    
    // Pick a resident and officer
    const residentIdx = i % 2;
    const resident = residentIdx === 0 ? resident1 : resident2;
    const officerIdx = i % 2;
    const officer = officerIdx === 0 ? officer1 : officer2;
    
    // Location: some without location, some with cluster
    let location = { indicator: 'unknown' };
    const hasLocation = i < 75; // 75 have locations, 5 don't
    
    if (hasLocation) {
      const clusterIdx = Math.floor(i / 20) % 3;
      const origin = clusters[clusterIdx];
      const grid = cellFor(origin.lat, origin.lng);
      const cluster = cellCenter(grid.row, grid.col);
      // Keep each synthetic cluster inside one 250m cell (old ±2.5km jitter defeated hotspots).
      const latOffset = (rng() - 0.5) * 0.0004;
      const lngOffset = (rng() - 0.5) * 0.0004;
      location = {
        indicator: 'approximate',
        area: ['South Mumbai', 'Central Mumbai', 'North Mumbai'][clusterIdx],
        point: {
          type: 'Point',
          coordinates: [cluster.lng + lngOffset, cluster.lat + latOffset]
        }
      };
    }
    
    // Description and landmark
    const descriptions = {
      pothole: 'Pothole beside the synthetic crossing needs inspection.',
      garbage: 'Overflowing collection bin beside the synthetic crossing.',
      streetlight: 'Streetlight not working along the synthetic footpath.',
      water_leak: 'Water pooling from a pipe near the synthetic crossing.'
    };
    const description = '[Demo report] ' + descriptions[category];
    
    // Build base report
    const baseReport = {
      category,
      description,
      location,
      status
    };
    
    const reporter = await User.findById(resident._id).select('email phone').lean();
    const public_ = buildPublicProjection(baseReport, reporter || {});
    
    // History events (always start with submitted)
    const history = [];
    history.push({
      eventId: randomUUID(),
      kind: 'submitted',
      toStatus: 'submitted',
      actorId: resident._id,
      actorRole: 'resident',
      at: createdAt
    });
    
    let version = 1;
    let assigneeId = null;
    let resolution = null;
    let resolvedAt = null;
    let photos = {};
    
    // Transition based on status
    if (status === 'assigned' || ['in_progress', 'resolved'].includes(status)) {
      assigneeId = officer._id;
      version++;
      const assignedAt = new Date(createdAt.getTime() + 1 * 3600 * 1000);
      history.push({
        eventId: randomUUID(),
        kind: 'assigned',
        fromStatus: 'submitted',
        toStatus: 'assigned',
        actorId: officer._id,
        actorRole: 'officer',
        at: assignedAt,
        assigneeId: officer._id
      });
    }
    
    if (['in_progress', 'resolved'].includes(status)) {
      version++;
      const startedAt = new Date(createdAt.getTime() + 2 * 3600 * 1000);
      history.push({
        eventId: randomUUID(),
        kind: 'in_progress',
        fromStatus: 'assigned',
        toStatus: 'in_progress',
        actorId: officer._id,
        actorRole: 'officer',
        at: startedAt
      });
    }
    
    if (status === 'resolved') {
      version++;
      const resolvedAtTime = new Date(createdAt.getTime() + 24 * 3600 * 1000); // Resolved next day
      resolvedAt = resolvedAtTime;
      
      // Create synthetic photos (some publishable, some not)
      // Among resolved (i % 5 === 3), first 6 get publishable=true, rest get publishable=false
      const resolvedCount = Math.floor(i / 5);
      const isPublishable = resolvedCount < 6; // First 6 resolved reports
      let originalPhoto = null;
      let afterPhoto = null;
      try {
        const originalBuffer = await generateDemoImage(i);
        originalPhoto = {
          key: `${config.media.prefix}/reports/original/${randomUUID()}`,
          provider: 'local',
          contentType: 'image/jpeg',
          bytes: originalBuffer.length,
          width: 100 + Math.floor(rng() * 50),
          height: 100 + Math.floor(rng() * 50),
          publishable: isPublishable,
          uploadedAt: createdAt
        };
        await media.put(originalPhoto.key, originalBuffer, 'image/jpeg');
        
        const afterBuffer = await generateDemoImage(i + 1000);
        afterPhoto = {
          key: `${config.media.prefix}/reports/after/${randomUUID()}`,
          provider: 'local',
          contentType: 'image/jpeg',
          bytes: afterBuffer.length,
          width: 100 + Math.floor(rng() * 50),
          height: 100 + Math.floor(rng() * 50),
          publishable: isPublishable,
          uploadedAt: resolvedAtTime
        };
        await media.put(afterPhoto.key, afterBuffer, 'image/jpeg');
      } catch (err) {
        console.error('Photo generation error:', err.message);
      }
      
      if (originalPhoto) photos.original = originalPhoto;
      if (afterPhoto) photos.after = afterPhoto;
      
      resolution = {
        note: `Fixed on ${resolvedAtTime.toLocaleDateString()}. Work completed successfully.`,
        publicNote: isPublishable ? `Completed and verified. The issue has been resolved.` : null,
        resolverId: officer._id,
        resolvedAt
      };
      
      history.push({
        eventId: randomUUID(),
        kind: 'resolved',
        fromStatus: 'in_progress',
        toStatus: 'resolved',
        actorId: officer._id,
        actorRole: 'officer',
        at: resolvedAtTime
      });
    }
    
    if (status === 'withdrawn') {
      version++;
      const withdrawnAt = new Date(createdAt.getTime() + 1 * 3600 * 1000);
      history.push({
        eventId: randomUUID(),
        kind: 'withdrawn',
        fromStatus: 'submitted',
        toStatus: 'withdrawn',
        actorId: resident._id,
        actorRole: 'resident',
        at: withdrawnAt
      });
    }
    
    // Add confirmations for some open reports from the other resident
    let confirmationUserIds = [];
    let confirmationCount = 0;
    if (OPEN_STATUSES.includes(status) && i < 2 && i % 2 === 0) {
      // Resident B confirms resident A's reports (at least 1 open report with nearby point)
      const otherResident = residentIdx === 0 ? resident2 : resident1;
      confirmationUserIds = [otherResident._id];
      confirmationCount = 1;
    }
    
    // Create report with deterministic publicId
    let publicId = null;
    for (let attempt = 0; attempt < 10; attempt++) {
      publicId = `CF-${String(reportIdx++).padStart(8, '0')}`;
      const existing = await Report.findOne({ publicId });
      if (!existing) break;
    }
    
    const demoFixture = i === 0 || i === 1; // First 2 are marked as demo fixtures
    
    const doc = {
      publicId,
      reporterId: resident._id,
      category,
      description,
      location,
      photos,
      status,
      assigneeId,
      version,
      history,
      resolution,
      resolvedAt,
      confirmations: { userIds: confirmationUserIds, count: confirmationCount },
      public: public_,
      demoFixture,
      createdAt,
      updatedAt: status === 'resolved' ? resolvedAt : createdAt
    };
    
    await Report.create(doc);
    reports.push(doc);
  }
  
  // Compute counts
  const counts = {
    total: reports.length,
    byStatus: {},
    byCategory: {},
    residents: 2,
    officers: 2
  };
  
  for (const status of STATUSES) {
    counts.byStatus[status] = reports.filter(r => r.status === status).length;
  }
  
  for (const cat of CATEGORIES) {
    counts.byCategory[cat] = reports.filter(r => r.category === cat).length;
  }
  
  return counts;
}
