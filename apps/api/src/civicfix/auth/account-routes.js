import { createHash, randomBytes } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { z } from 'zod';
import { hashPassword, verifyPassword } from '../../auth.js';
import { ApiError, asyncRoute, badRequest, parseOr400, throttled, unauthenticated } from '../errors.js';
import { requireAuth } from './middleware.js';
import { clearSessionCookie, issueSession } from './tokens.js';
import { sessionResponse } from './routes.js';
import { createRateLimiter } from './rate-limit.js';

const emailSchema = z.object({ email: z.string().trim().max(254).email().transform(value => value.toLowerCase()) }).strict();
const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/);
const digest = token => createHash('sha256').update(token).digest('hex');
const invalidLink = () => badRequest('This link is invalid, expired or already used. Request a new link.', undefined, 'LINK_INVALID');
const unavailable = () => new ApiError(503, 'MAIL_UNAVAILABLE', 'Email recovery is not configured for this pilot. Contact the CivicFix project owner.');

export async function register(api, ctx) {
  const { models, now, config, mail } = ctx;
  const limit = (scope, count, windowMs) => createRateLimiter({ model: models.RateLimit, secret: config.jwt.secret, scope, limit: count, windowMs });
  const recoveryIp = limit('recovery-ip',20,3600000), recoveryEmail = limit('recovery-email',3,3600000);
  const resetIp = limit('reset-ip',10,900000), accountChange = limit('account-change',5,900000), verification = limit('verification',3,3600000);
  async function consume(limiter, key, res) {
    const at = now().getTime();
    if (!await limiter.consume(key,at)) { res.setHeader('Retry-After',limiter.retryAfter(at)); throw throttled(); }
  }
  async function revokeAll(userId) { await models.Session.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: now() } }); }
  async function deliver(user, kind, token, tokenDigest) {
    const pathname = kind === 'recovery' ? '/reset-password' : '/verify-email';
    const url = new URL(pathname, mail.publicUrl || config.mail.publicUrl);
    // Fragment keeps bearer tokens out of HTTP request URLs and referrers.
    url.hash = `token=${token}`;
    const title = kind === 'recovery' ? 'Reset your CivicFix password' : 'Verify your CivicFix email';
    await mail.send({ email: user.email, subject: title, text: `${title}\n\n${url.href}\n\nThis link expires in ${kind === 'recovery' ? '20 minutes' : '24 hours'} and works once. If you did not request it, ignore this email.`, key: `${kind}/${tokenDigest}` });
  }

  api.get('/auth/capabilities', (req,res) => res.json({ passwordRecovery: Boolean(mail.available), emailVerification: Boolean(mail.available) }));

  api.post('/auth/password', requireAuth, asyncRoute(async(req,res) => {
    const body = parseOr400(z.object({ currentPassword:z.string().min(1).max(128), newPassword:z.string().min(8).max(128) }).strict(),req.body);
    await consume(accountChange,req.auth.user.id,res);
    const user = await models.User.findById(req.auth.user.id);
    if (!user?.active) throw unauthenticated();
    if (!await verifyPassword(body.currentPassword,user.passwordHash)) throw new ApiError(403,'CURRENT_PASSWORD_INCORRECT','Your current password is incorrect.',{currentPassword:'INCORRECT'});
    if (body.newPassword === body.currentPassword) throw badRequest('Choose a different new password.',{newPassword:'SAME_PASSWORD'});
    const passwordHash = await hashPassword(body.newPassword);
    const updated = await models.User.findOneAndUpdate({_id:user._id,active:true,passwordHash:user.passwordHash},{$set:{passwordHash},$inc:{authVersion:1},$unset:{recovery:1}},{new:true});
    if (!updated) throw new ApiError(409,'CREDENTIALS_CHANGED','Your account changed. Sign in again.');
    await revokeAll(user._id);
    const session = await issueSession(ctx,updated,res);
    res.json(sessionResponse(updated,session.csrfToken,session.expiresAt));
  }));

  api.post('/auth/logout-all',requireAuth,asyncRoute(async(req,res) => {
    await models.User.updateOne({_id:req.auth.user.id},{$inc:{authVersion:1},$unset:{recovery:1}});
    await revokeAll(req.auth.user.id);clearSessionCookie(ctx,res);res.status(204).send();
  }));

  api.post('/auth/password/forgot',asyncRoute(async(req,res) => {
    const body = parseOr400(emailSchema,req.body);
    await consume(recoveryIp,req.ip,res); await consume(recoveryEmail,body.email,res);
    if (!mail.available) throw unavailable();
    const started = Date.now(), token = randomBytes(32).toString('hex'), tokenDigest = digest(token);
    try {
      const user = await models.User.findOne({email:body.email,active:true});
      if (user) {
        await models.User.updateOne({_id:user._id,active:true},{$set:{recovery:{digest:tokenDigest,expiresAt:new Date(now().getTime()+20*60000),credentialVersion:user.authVersion||0}}});
        try { await deliver(user,'recovery',token,tokenDigest); }
        catch {
          await models.User.updateOne({_id:user._id,'recovery.digest':tokenDigest},{$unset:{recovery:1}});
          console.error('[civicfix] account mail failed',{requestId:req.requestId,kind:'recovery'});
        }
      }
    } finally {
      // The transport is bounded to 1.5s; use a 2s response floor for known/unknown accounts.
      await (ctx.recoveryWait || pause)(Math.max(0,2000-(Date.now()-started)));
    }
    res.status(202).json({message:'If an active account uses that email, check your inbox for a recovery link. If it does not arrive, try again later.'});
  }));

  api.post('/auth/password/reset',asyncRoute(async(req,res) => {
    const body = parseOr400(z.object({token:tokenSchema,newPassword:z.string().min(8).max(128)}).strict(),req.body);
    await consume(resetIp,req.ip,res);
    const tokenDigest = digest(body.token);
    const user = await models.User.findOne({'recovery.digest':tokenDigest,'recovery.expiresAt':{$gt:now()},active:true});
    if (!user || (user.authVersion||0)!==user.recovery.credentialVersion) throw invalidLink();
    const passwordHash = await hashPassword(body.newPassword);
    // Consumption and credential replacement are atomic in the same user document.
    const updated = await models.User.findOneAndUpdate({_id:user._id,'recovery.digest':tokenDigest,'recovery.expiresAt':{$gt:now()},active:true,passwordHash:user.passwordHash},{$set:{passwordHash,emailVerifiedAt:now()},$inc:{authVersion:1},$unset:{recovery:1,verification:1}},{new:true});
    if (!updated) throw invalidLink();
    await revokeAll(user._id);clearSessionCookie(ctx,res);res.status(204).send();
  }));

  api.post('/auth/email/request',requireAuth,asyncRoute(async(req,res) => {
    await consume(verification,req.auth.user.id,res);
    if (!mail.available) throw unavailable();
    const user = await models.User.findById(req.auth.user.id);
    if (user.emailVerifiedAt) return res.json({alreadyVerified:true});
    const token = randomBytes(32).toString('hex'), tokenDigest = digest(token);
    await models.User.updateOne({_id:user._id},{$set:{verification:{digest:tokenDigest,expiresAt:new Date(now().getTime()+24*3600000)}}});
    try { await deliver(user,'verification',token,tokenDigest); }
    catch { await models.User.updateOne({_id:user._id,'verification.digest':tokenDigest},{$unset:{verification:1}});throw new ApiError(503,'MAIL_UNAVAILABLE','Verification email could not be sent. Try again later.'); }
    res.status(202).json({message:'Verification email requested. Check your inbox.'});
  }));

  api.post('/auth/email/verify',asyncRoute(async(req,res) => {
    const body = parseOr400(z.object({token:tokenSchema}).strict(),req.body);
    await consume(resetIp,req.ip,res);
    const user = await models.User.findOneAndUpdate({'verification.digest':digest(body.token),'verification.expiresAt':{$gt:now()},active:true},{$set:{emailVerifiedAt:now()},$unset:{verification:1}},{new:true});
    if (!user) throw invalidLink();
    res.status(204).send();
  }));
}
