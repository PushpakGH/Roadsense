import test from "node:test";
import assert from "node:assert/strict";
import { QueryClient } from "@tanstack/react-query";
import {
  preferencesReducer,
  setTheme,
  setLanguage,
  readPreferences,
} from "../src/state/store.js";
import { normalizeSearch } from "../src/search.js";
import { api } from "../src/data.js";
import {
  requestOptions,
  acceptReportResponse,
  dataKey,
  clearAccountCache,
  queryClient,
  sessionKey,
  sessionOptions,
} from "../src/state/queries.js";

test("preferences validate stored values and keep UI state separate from server data", () => {
  assert.deepEqual(readPreferences({ getItem: () => "<bad>" }), {
    theme: "system",
    language: "en",
    menuOpen: false,
  });
  assert.equal(
    readPreferences({
      getItem() {
        throw Error("blocked");
      },
    }).theme,
    "system",
  );
  let state = preferencesReducer(undefined, setTheme("dark"));
  state = preferencesReducer(state, setLanguage("hi"));
  assert.equal(state.theme, "dark");
  assert.equal(state.language, "hi");
  state = preferencesReducer(state, setTheme("malicious"));
  assert.equal(state.theme, "system");
  assert.deepEqual(Object.keys(state).sort(), [
    "language",
    "menuOpen",
    "theme",
  ]);
});
test("URL search validates enums, bounds pagination and disallows external next redirects", () => {
  assert.deepEqual(
    normalizeSearch({
      page: "-1",
      category: "<script>",
      status: "admin",
      next: "https://bad.test",
      q: "  crossing  ",
      sort: "newest",
    }),
    { q: "crossing", sort: "newest" },
  );
  assert.deepEqual(
    normalizeSearch({
      page: "2",
      category: "pothole",
      status: "assigned",
      next: "report",
    }),
    { category: "pothole", status: "assigned", page: 2, next: "report" },
  );
  assert.equal(normalizeSearch({ q: "x".repeat(200) }).q.length, 100);
});
test("concurrent identical reads deduplicate; different users cannot share private query keys", async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 5));
    return Response.json({ items: [{ publicId: "CF-TEST" }] });
  };
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: 10000, retry: false } },
  });
  try {
    const result = await Promise.all([
      client.fetchQuery(requestOptions("/reports", "a")),
      client.fetchQuery(requestOptions("/reports", "b")),
    ]);
    assert.equal(calls, 1);
    assert.deepEqual(result[0], result[1]);
    assert.notDeepEqual(
      dataKey("/me/reports", "a"),
      dataKey("/me/reports", "b"),
    );
    assert.deepEqual(dataKey("/reports", "a"), dataKey("/reports", "b"));
    await client.fetchQuery(requestOptions("/me/reports", "a"));
    await client.fetchQuery(requestOptions("/me/reports", "b"));
    assert.equal(calls, 3);
    await clearAccountCache(client);
    assert.equal(client.getQueryCache().getAll().length, 0);
  } finally {
    client.clear();
    globalThis.fetch = original;
  }
});
test("cancelled reads abort their fetch and never cache late private responses", async () => {
  const original = globalThis.fetch;
  let signal;
  globalThis.fetch = (_url, options) =>
    new Promise((resolve, reject) => {
      signal = options.signal;
      signal.addEventListener(
        "abort",
        () => reject(new DOMException("Aborted", "AbortError")),
        { once: true },
      );
    });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  try {
    const request = client
      .fetchQuery(requestOptions("/me/reports", "a"))
      .catch(() => undefined);
    await client.cancelQueries({ queryKey: ["data"] });
    await request;
    assert.equal(signal.aborted, true);
    assert.equal(client.getQueryData(dataKey("/me/reports", "a")), undefined);
  } finally {
    client.clear();
    globalThis.fetch = original;
  }
});
test("login/account change, CSRF, mutation invalidation and 401 purge are coherent", async () => {
  const original = globalThis.fetch;
  let sent;
  try {
    queryClient.setQueryData(dataKey("/me/reports", "old"), {
      private: "old account",
    });
    globalThis.fetch = async (_url, options) => {
      sent = options;
      return Response.json({
        user: { id: "new", role: "resident" },
        csrfToken: "fixture-csrf",
      });
    };
    await api("/auth/login", "POST", {
      email: "test@example.invalid",
      password: "synthetic-fixture",
    });
    assert.equal(
      queryClient.getQueryData(dataKey("/me/reports", "old")),
      undefined,
    );
    assert.equal(queryClient.getQueryData(sessionKey).user.id, "new");
    queryClient.setQueryData(dataKey("/reports", "new"), { items: [] });
    await api("/me/reports", "POST", { description: "Synthetic report" });
    assert.equal(sent.headers["X-CSRF-Token"], "fixture-csrf");
    assert.equal(sent.credentials, "same-origin");
    assert.equal(sent.cache, "no-store");
    assert.equal(
      queryClient.getQueryState(dataKey("/reports", "new")).isInvalidated,
      true,
    );
    queryClient.setQueryData(dataKey("/me/reports", "new"), {
      private: "new account",
    });
    globalThis.fetch = async () =>
      Response.json(
        { error: { code: "UNAUTHENTICATED", message: "Sign in required." } },
        { status: 401 },
      );
    await assert.rejects(api("/me/reports"), (error) => error.status === 401);
    assert.equal(queryClient.getQueryData(sessionKey).user, null);
    assert.equal(
      queryClient.getQueryCache().findAll({ queryKey: ["data"] }).length,
      0,
    );
  } finally {
    queryClient.clear();
    globalThis.fetch = original;
  }
});

test("a session read started before login cannot overwrite the new account", async () => {
  const original = globalThis.fetch;
  let signal;
  try {
    globalThis.fetch = (url, options) =>
      url.endsWith("/auth/session")
        ? new Promise((resolve, reject) => {
            signal = options.signal;
            signal.addEventListener(
              "abort",
              () => reject(new DOMException("Aborted", "AbortError")),
              { once: true },
            );
          })
        : Promise.resolve(
            Response.json({
              user: { id: "newest", role: "resident" },
              csrfToken: "new-csrf",
            }),
          );
    const old = queryClient
      .fetchQuery({ ...sessionOptions, retry: false })
      .catch(() => undefined);
    await api("/auth/login", "POST", {
      email: "synthetic@example.invalid",
      password: "synthetic-fixture",
    });
    await old;
    assert.equal(signal.aborted, true);
    assert.equal(queryClient.getQueryData(sessionKey).user.id, "newest");
  } finally {
    queryClient.clear();
    globalThis.fetch = original;
  }
});

test('password renewal and all-device logout replace CSRF and purge private cached data', async()=>{
 const original=globalThis.fetch;let sent;
 try{
  queryClient.setQueryData(dataKey('/me/reports','member'),{items:[{private:true}]});
  globalThis.fetch=async(_url,options)=>{sent=options;return Response.json({user:{id:'member',role:'resident'},csrfToken:'renewed-fixture'});};
  await api('/auth/password','POST',{currentPassword:'fixture-old',newPassword:'fixture-new'});
  assert.equal(queryClient.getQueryData(dataKey('/me/reports','member')),undefined);assert.equal(queryClient.getQueryData(sessionKey).user.id,'member');
  globalThis.fetch=async(_url,options)=>{sent=options;return new Response(null,{status:204});};
  await api('/auth/logout-all','POST',{});assert.equal(sent.headers['X-CSRF-Token'],'renewed-fixture');assert.equal(queryClient.getQueryData(sessionKey).user,null);
  await api('/auth/email/verify','POST',{token:'synthetic'});assert.equal(sent.headers['X-CSRF-Token'],undefined);
 }finally{globalThis.fetch=original;queryClient.clear();}
});


test('late report save cannot leak into a new account and a current save updates its detail immediately',()=>{
 const client=new QueryClient();
 client.setQueryData(sessionKey,{user:{id:'new-user'}});
 assert.equal(acceptReportResponse(client,'old-user',{id:'report',description:'private-old'}),false);
 assert.equal(client.getQueryCache().findAll({queryKey:['data']}).length,0);
 assert.equal(acceptReportResponse(client,'new-user',{id:'report',description:'saved'}),true);
 assert.equal(client.getQueryData(dataKey('/me/reports/report','new-user')).description,'saved');
 client.clear();
});
