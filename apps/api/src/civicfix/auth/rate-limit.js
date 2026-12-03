import { createHmac } from 'node:crypto';

// Shared fixed windows survive cold starts. TTL is cleanup; bucket keys enforce
// expiry immediately even before Mongo's TTL sweeper runs. Store no raw IP/email.
export function createRateLimiter({ model, scope, secret, limit, windowMs }) {
  const bucket = nowMs => Math.floor(nowMs / windowMs);
  const keyFor = (key, nowMs) => createHmac('sha256', secret)
    .update(JSON.stringify([scope, key, bucket(nowMs)])).digest('hex');
  const resetAt = nowMs => new Date((bucket(nowMs) + 1) * windowMs);
  return {
    async blocked(key, nowMs) {
      const row = await model.findById(keyFor(key, nowMs)).select('count').lean();
      return Boolean(row && row.count >= limit);
    },
    async consume(key, nowMs) {
      const _id = keyFor(key, nowMs);
      const update = { $inc: { count: 1 }, $setOnInsert: { resetAt: resetAt(nowMs) } };
      let row;
      try {
        row = await model.findOneAndUpdate({ _id }, update, { upsert: true, new: true });
      } catch (error) {
        if (error?.code !== 11000) throw error;
        // Concurrent first attempts from separate instances can race on upsert.
        row = await model.findOneAndUpdate({ _id }, { $inc: { count: 1 } }, { new: true });
      }
      return row.count <= limit;
    },
    retryAfter(nowMs) { return Math.max(1, Math.ceil((resetAt(nowMs).getTime() - nowMs) / 1000)); }
  };
}
