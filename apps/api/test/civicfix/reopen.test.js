import test from "node:test";
import assert from "node:assert/strict";
import { startTestApi, makeJpeg, photoForm } from "./helpers.js";
import { priorityScore } from "../../src/civicfix/triage.js";

test("resident repair dispute and reassigned work", async (t) => {
  let now = new Date("2026-12-03T10:00:00Z");
  const api = await startTestApi({ now: () => new Date(now) });
  t.after(() => api.stop());
  const owner = await api.createUser({
    email: "reopen-owner@example.invalid",
    displayName: "Owner",
  });
  await api.createUser({ email: "reopen-stranger@example.invalid" });
  const officer = await api.createUser({
    email: "reopen-officer@example.invalid",
    role: "officer",
  });
  await api.createUser({
    email: "reopen-officer2@example.invalid",
    role: "officer",
  });
  const resident = api.client(),
    stranger = api.client(),
    staff = api.client(),
    staff2 = api.client();
  await resident.login(owner.email);
  await stranger.login("reopen-stranger@example.invalid");
  await staff.login(officer.email);
  await staff2.login("reopen-officer2@example.invalid");
  const resolved = async (withPhoto = false) => {
    let r = await resident.post("/me/reports", {
      json: {
        category: "water_leak",
        description: "[Demo report] Water leaking near the synthetic crossing.",
      },
    });
    assert.equal(r.status, 201);
    const path = "/officer/reports/" + r.body.id;
    r = await staff.post(path + "/assign", {
      json: { version: r.body.version, assigneeId: String(officer._id) },
    });
    assert.equal(r.status, 200);
    r = await staff.post(path + "/start", {
      json: { version: r.body.version },
    });
    assert.equal(r.status, 200);
    r = await staff.post(
      path + "/resolve",
      withPhoto
        ? {
            form: photoForm(
              {
                version: r.body.version,
                note: "Synthetic repair recorded.",
                photoPublishable: true,
              },
              await makeJpeg(),
            ),
          }
        : {
            json: {
              version: r.body.version,
              note: "Synthetic repair recorded.",
            },
          },
    );
    assert.equal(r.status, 200);
    return r.body;
  };
  const reason =
    "Still leaking at the crossing. Contact reopen-owner@example.invalid";
  let current;
  await t.test(
    "full photo journey, conditional reopen, safe timeline, old evidence retained",
    async () => {
      current = await resolved(true);
      const before = await resident.get("/me/reports/" + current.id);
      assert.ok(before.body.allowedActions.includes("reopen"));
      assert.equal(before.body.resolution.hasAfterPhoto, true);
      const result = await resident.post(
        "/me/reports/" + current.id + "/reopen",
        { json: { version: current.version, reason } },
      );
      assert.equal(result.status, 200);
      assert.equal(result.body.status, "assigned");
      assert.equal(result.body.reopenCount, 1);
      assert.equal(result.body.resolution, null);
      assert.equal(result.body.photos.after, null);
      assert.equal(result.body.version, current.version + 1);
      const saved = await api.models.Report.findById(current.id).lean();
      assert.equal(saved.resolvedAt, null);
      assert.equal(String(saved.assigneeId), String(officer._id));
      assert.equal(saved.resolutionHistory.length, 1);
      assert.ok(saved.resolutionHistory[0].afterPhoto.key);
      const pub = await api.client().get("/reports/" + current.publicId);
      assert.equal(pub.body.timeline.at(-1).kind, "reopened");
      assert.ok(!JSON.stringify(pub.body).includes(owner.email));
      assert.ok(!JSON.stringify(pub.body).includes("resolutionHistory"));
      assert.equal(
        (
          await api
            .client()
            .get("/reports/" + current.publicId + "/photos/after")
        ).status,
        404,
      );
      const view = await staff.get("/officer/reports/" + current.id);
      assert.ok(view.body.allowedActions.includes("start"));
      assert.equal(view.body.triage.priority, 50);
      const list = await staff.get("/officer/reports?view=open&sort=priority");
      assert.equal(list.body.items[0].id, current.id);
      assert.equal(
        list.body.items[0].triage.priority,
        priorityScore(saved, now),
      );
      current = result.body;
    },
  );
  await t.test(
    "officer reopen notification, receipt isolation, role guards",
    async () => {
      const alerts = await staff.get("/officer/notifications");
      assert.equal(alerts.status, 200);
      assert.equal(alerts.body.total, 1);
      const id = alerts.body.items[0].eventId;
      assert.equal(alerts.body.items[0].kind, "reopened");
      assert.equal((await staff2.get("/officer/notifications")).body.total, 0);
      assert.equal(
        (
          await staff2.post("/officer/notifications/read", {
            json: { eventIds: [id] },
          })
        ).status,
        404,
      );
      assert.equal((await resident.get("/officer/notifications")).status, 403);
      assert.equal(
        (await api.client().get("/officer/notifications")).status,
        401,
      );
      assert.equal(
        (
          await staff.post("/officer/notifications/read", {
            json: { eventIds: [id] },
          })
        ).body.unreadCount,
        0,
      );
    },
  );
  await t.test(
    "repeat completion requires fresh after-photo and updates no-photo counts",
    async () => {
      let r = await staff.post("/officer/reports/" + current.id + "/start", {
        json: { version: current.version },
      });
      r = await staff.post("/officer/reports/" + current.id + "/resolve", {
        json: {
          version: r.body.version,
          note: "Second synthetic repair, no photo attached.",
        },
      });
      assert.equal(r.status, 200);
      assert.equal(r.body.resolution.hasAfterPhoto, false);
      const insights = await staff.get("/officer/insights");
      assert.equal(insights.body.totals.resolvedWithoutPhoto, 1);
      current = r.body;
    },
  );
  await t.test(
    "ownership, role, validation and stale-version checks",
    async () => {
      const path = "/me/reports/" + current.id + "/reopen";
      assert.equal(
        (
          await stranger.post(path, {
            json: { version: current.version, reason },
          })
        ).status,
        404,
      );
      assert.equal(
        (await staff.post(path, { json: { version: current.version, reason } }))
          .status,
        403,
      );
      assert.equal(
        (
          await api
            .client()
            .post(path, { json: { version: current.version, reason } })
        ).status,
        401,
      );
      assert.equal(
        (
          await resident.post(path, {
            json: { version: current.version, reason: "short" },
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await resident.post(path, {
            json: { version: current.version - 1, reason },
          })
        ).body.error.code,
        "VERSION_CONFLICT",
      );
      assert.equal(
        (
          await resident.post(path, {
            json: {
              version: current.version,
              reason,
              assigneeId: String(officer._id),
            },
          })
        ).status,
        400,
      );
    },
  );
  await t.test(
    "concurrent reopen counts once and cannot skip workflow",
    async () => {
      const path = "/me/reports/" + current.id + "/reopen";
      const pair = await Promise.all([
        resident.post(path, { json: { version: current.version, reason } }),
        resident.post(path, { json: { version: current.version, reason } }),
      ]);
      assert.deepEqual(pair.map((r) => r.status).sort(), [200, 409]);
      const saved = await api.models.Report.findById(current.id).lean();
      assert.equal(saved.reopenCount, 2);
      assert.equal(saved.resolutionHistory.length, 2);
      assert.equal(
        (
          await resident.post(path, {
            json: { version: saved.version, reason },
          })
        ).body.error.code,
        "INVALID_TRANSITION",
      );
      const insights = await staff.get("/officer/insights");
      assert.equal(insights.body.totals.resolved, 0);
      assert.equal(insights.body.totals.resolvedWithoutPhoto, 0);
    },
  );
  await t.test(
    "second-resident confirmation raises queue priority exactly once",
    async () => {
      const path = "/officer/reports/" + current.id;
      const before = await staff.get(path);
      const confirm = "/me/confirmations/" + current.publicId;
      assert.equal((await stranger.put(confirm)).status, 200);
      const after = await staff.get(path);
      assert.equal(after.body.triage.priority, before.body.triage.priority + 1);
      assert.equal(after.body.version, before.body.version);
      assert.equal((await stranger.put(confirm)).status, 200);
      assert.equal(
        (await staff.get(path)).body.triage.priority,
        after.body.triage.priority,
      );
    },
  );
  await t.test(
    "owner search/category filters retain ownership and treat regex punctuation literally",
    async () => {
      const mine = await resident.get(
        "/me/reports?category=water_leak&q=%5BDemo%20report%5D",
      );
      assert.equal(mine.status, 200);
      assert.ok(mine.body.items.length > 0);
      assert.equal(
        (
          await stranger.get(
            "/me/reports?category=water_leak&q=%5BDemo%20report%5D",
          )
        ).body.total,
        0,
      );
      assert.equal(
        (await resident.get("/me/reports?category=garbage")).body.total,
        0,
      );
      assert.equal(
        (await resident.get("/me/reports?category=water_leak&q=.%2A")).body
          .total,
        0,
      );
    },
  );
  await t.test(
    "seven-day inclusive deadline then expiry, even with a still-valid new session",
    async () => {
      const r = await resolved();
      now = new Date(now.getTime() + 7 * 86400000);
      await resident.login(owner.email);
      const view = await resident.get("/me/reports/" + r.id);
      assert.ok(view.body.allowedActions.includes("reopen"));
      now = new Date(now.getTime() + 1);
      const response = await resident.post("/me/reports/" + r.id + "/reopen", {
        json: { version: r.version, reason },
      });
      assert.equal(response.status, 409);
      assert.equal(response.body.error.code, "REOPEN_WINDOW_CLOSED");
      assert.ok(
        !(
          await resident.get("/me/reports/" + r.id)
        ).body.allowedActions.includes("reopen"),
      );
      now = new Date(now.getTime() - 1);
      assert.equal(
        (
          await resident.post("/me/reports/" + r.id + "/reopen", {
            json: { version: r.version, reason },
          })
        ).status,
        200,
      );
    },
  );
  await t.test(
    "inactive previous assignee cannot silently receive reopened work",
    async () => {
      now = new Date("2026-12-03T10:00:00Z");
      await staff.login(officer.email);
      await resident.login(owner.email);
      const r = await resolved();
      await api.models.User.updateOne(
        { _id: officer._id },
        { $set: { active: false } },
      );
      const response = await resident.post("/me/reports/" + r.id + "/reopen", {
        json: { version: r.version, reason },
      });
      assert.equal(response.status, 409);
      assert.equal(response.body.error.code, "ASSIGNEE_UNAVAILABLE");
      assert.equal((await api.models.Report.findById(r.id)).status, "resolved");
    },
  );
});
