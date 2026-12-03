// CivicFix persistence. Uses its own mongoose Connection so RoadSense models/DBs are never touched.
import mongoose from 'mongoose';
import { CATEGORIES, EVENT_KINDS, ROLES, STATUSES } from './constants.js';

const { Schema } = mongoose;
const ObjectId = Schema.Types.ObjectId;

const pointSchema = new Schema({
  type: { type: String, enum: ['Point'], required: true },
  coordinates: { type: [Number], required: true } // [lng, lat]
}, { _id: false });

const photoRefSchema = new Schema({
  key: { type: String, required: true },        // generated storage key; never sent to clients
  provider: { type: String, enum: ['local', 'cloudinary'], required: true },
  contentType: { type: String, enum: ['image/jpeg', 'image/png'], required: true },
  bytes: Number,
  width: Number,
  height: Number,
  publishable: { type: Boolean, default: false }, // explicit uploader publication consent
  uploadedAt: { type: Date, default: Date.now }
}, { _id: false });

const historySchema = new Schema({
  eventId: { type: String, required: true },    // stable id (uuid) used by notifications/read receipts
  kind: { type: String, enum: EVENT_KINDS, required: true },
  fromStatus: { type: String, enum: STATUSES },
  toStatus: { type: String, enum: STATUSES },
  actorId: { type: ObjectId, required: true },
  actorRole: { type: String, enum: ROLES, required: true },
  at: { type: Date, required: true },
  note: String,          // canonical text (protected)
  publicNote: String,    // screened text, null when withheld
  assigneeId: ObjectId   // for assigned events
}, { _id: false });

const reportSchema = new Schema({
  publicId: { type: String, required: true, unique: true },
  reporterId: { type: ObjectId, required: true },
  requestKey: { type: String },                 // duplicate-submit protection, unique per reporter
  category: { type: String, enum: CATEGORIES, required: true },
  description: { type: String, required: true },
  location: {
    landmark: String,
    area: String,
    point: { type: pointSchema, default: undefined }, // submitted point (protected)
    indicator: { type: String, enum: ['approximate', 'unknown'], required: true }
  },
  photos: {
    original: { type: photoRefSchema, default: undefined },
    after: { type: photoRefSchema, default: undefined }
  },
  status: { type: String, enum: STATUSES, required: true, default: 'submitted' },
  assigneeId: { type: ObjectId, default: null },
  version: { type: Number, required: true, default: 1 },
  history: { type: [historySchema], default: [] },
  resolution: {
    type: new Schema({
      note: { type: String, required: true },
      publicNote: String,
      resolverId: { type: ObjectId, required: true },
      resolvedAt: { type: Date, required: true }
    }, { _id: false }),
    default: null
  },
  resolvedAt: { type: Date, default: null },
  reopenCount: { type: Number, default: 0 },
  // Preserve prior completion evidence when the resident disputes a repair.
  // Storage references remain protected; only the current completion is delivered by photo routes.
  resolutionHistory: { type: [new Schema({
    note: String, publicNote: String, resolverId: ObjectId, resolvedAt: Date,
    afterPhoto: { type: photoRefSchema, default: undefined }
  }, { _id: false })], default: [] },
  confirmations: {
    userIds: { type: [ObjectId], default: [] },  // private membership; never public
    count: { type: Number, default: 0 }
  },
  // Server-derived public projection. Public routes read ONLY this sub-document (plus status/category/dates).
  public: {
    eligible: { type: Boolean, default: false },
    description: String,
    locationLabel: String,
    point: { type: pointSchema, default: undefined }, // approximate
    searchText: String,
    withheldReason: String
  },
  moderation: { hidden: { type: Boolean, default: false }, reason: String, at: Date, actorId: ObjectId },
  demoFixture: { type: Boolean, default: false }
}, { timestamps: true });

reportSchema.index({ reporterId: 1, createdAt: -1, _id: -1 });
reportSchema.index({ reporterId: 1, requestKey: 1 }, { unique: true, partialFilterExpression: { requestKey: { $type: 'string' } } });
reportSchema.index({ status: 1, category: 1, createdAt: -1 });
reportSchema.index({ assigneeId: 1, status: 1 });
reportSchema.index({ 'public.eligible': 1, status: 1, createdAt: -1 });
reportSchema.index({ 'public.point': '2dsphere' }, { sparse: true });
reportSchema.index({ 'location.point': '2dsphere' }, { sparse: true });
reportSchema.index({ resolvedAt: -1 });

const userSchema = new Schema({
  email: { type: String, required: true, lowercase: true, trim: true, unique: true },
  displayName: { type: String, required: true, trim: true },
  phone: { type: String, default: null },
  passwordHash: { type: String, required: true },
  authVersion: { type: Number, default: 0 },
  emailVerifiedAt: { type: Date, default: null },
  recovery: { digest: String, expiresAt: Date, credentialVersion: Number },
  verification: { digest: String, expiresAt: Date },
  role: { type: String, enum: ROLES, required: true },
  active: { type: Boolean, default: true }
}, { timestamps: true });

userSchema.index({ 'recovery.digest': 1 }, { sparse: true });
userSchema.index({ 'verification.digest': 1 }, { sparse: true });

const sessionSchema = new Schema({
  jti: { type: String, required: true, unique: true }, // JWT id; revocation is checked on every request
  userId: { type: ObjectId, required: true, index: true },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
  lastSeenAt: Date
}, { timestamps: true });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const receiptSchema = new Schema({
  userId: { type: ObjectId, required: true },
  eventId: { type: String, required: true },
  readAt: { type: Date, default: Date.now }
});
receiptSchema.index({ userId: 1, eventId: 1 }, { unique: true });

const rateLimitSchema = new Schema({
  _id: String,
  count: { type: Number, required: true },
  resetAt: { type: Date, required: true }
}, { versionKey: false });
rateLimitSchema.index({ resetAt: 1 }, { expireAfterSeconds: 0 });

// Create (or reuse) a dedicated connection and its models.
export function createModels(connection) {
  const m = (name, schema, collection) => connection.models[name] || connection.model(name, schema, collection);
  return {
    connection,
    RateLimit: m('RateLimit', rateLimitSchema, 'auth_rate_limits'),
    User: m('User', userSchema, 'users'),
    Session: m('Session', sessionSchema, 'sessions'),
    Report: m('Report', reportSchema, 'reports'),
    NotificationReceipt: m('NotificationReceipt', receiptSchema, 'notification_receipts')
  };
}

const cache = new Map();
// Serverless-friendly: one connection per URI per process.
export async function connectModels(uri) {
  if (cache.has(uri)) return cache.get(uri);
  const promise = (async () => {
    const connection = mongoose.createConnection(uri, {
      serverSelectionTimeoutMS: 5000, autoIndex: false,
      maxPoolSize: 10, minPoolSize: 0, maxIdleTimeMS: 60000
    });
    try {
      await connection.asPromise();
      const models = createModels(connection);
      // Add required indexes; never delete independently managed indexes on a cold start.
      await Promise.all(Object.values(models).filter(x => x?.createIndexes).map(model => model.createIndexes()));
      return models;
    } catch (error) {
      await connection.close().catch(() => {});
      throw error;
    }
  })();
  cache.set(uri, promise);
  promise.catch(() => cache.delete(uri));
  return promise;
}

export async function disconnectModels(uri) {
  const p = cache.get(uri);
  if (!p) return;
  cache.delete(uri);
  try { await (await p).connection.close(); } catch {}
}
