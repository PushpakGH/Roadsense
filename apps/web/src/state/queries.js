import { QueryClient } from "@tanstack/react-query";
import { api, subscribeApi } from "../data.js";

export const sessionKey = ["session"];
export const isPrivate = (path) => /^\/(me|officer)(\/|$)/.test(path || "");
export function dataKey(path, userId) {
  return ["data", isPrivate(path) ? userId || "signed-out" : "public", path];
}
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15000,
      gcTime: 300000,
      retry: (count, error) =>
        count < 1 && (!error.status || error.status >= 500),
      refetchOnWindowFocus: true,
    },
    mutations: { retry: false, gcTime: 0 },
  },
});
// Never let a late mutation response repopulate another account's private cache.
export function acceptReportResponse(client,userId,report){
  if(!userId||client.getQueryData(sessionKey)?.user?.id!==userId||!report?.id)return false;
  client.setQueryData(dataKey('/me/reports/'+report.id,userId),report);
  return true;
}
export function requestOptions(path, userId) {
  return {
    queryKey: dataKey(path, userId),
    queryFn: ({ signal }) => api(path, "GET", undefined, { signal }),
  };
}
export const sessionOptions = {
  queryKey: sessionKey,
  queryFn: ({ signal }) => api("/auth/session", "GET", undefined, { signal }),
  staleTime: 30000,
  refetchInterval: 60000,
  retry: 1,
};
export function clearAccountCache(client = queryClient) {
  const cancelled = client.cancelQueries({ queryKey: ["data"] });
  client.removeQueries({ queryKey: ["data"] });
  client.getMutationCache().clear();
  return cancelled;
}
let identity;
subscribeApi(({ path, data, status }) => {
  if (status === 401) {
    void queryClient.cancelQueries({ queryKey: sessionKey });
    queryClient.setQueryData(sessionKey, { user: null, csrfToken: null });
    void clearAccountCache();
    return;
  }
  if (["/auth/logout","/auth/logout-all","/auth/password/reset"].includes(path)) {
    void queryClient.cancelQueries({ queryKey: sessionKey });
    identity = null;
    void clearAccountCache();
    queryClient.setQueryData(sessionKey, { user: null, csrfToken: null });
    return;
  }
  if (["/auth/login", "/auth/register", "/auth/password"].includes(path)) {
    void queryClient.cancelQueries({ queryKey: sessionKey });
    identity = data.user?.id || null;
    void clearAccountCache();
    queryClient.setQueryData(sessionKey, data);
    return;
  }
  if (path === "/auth/session") {
    const next = data.user?.id || null;
    if (identity !== undefined && identity !== next) void clearAccountCache();
    identity = next;
    return;
  }
  if (path === "/auth/email/verify") void queryClient.invalidateQueries({queryKey:sessionKey});
  // Metadata changes also affect public projections, lists, counts and officer triage.
  // Only mounted queries refetch; inactive entries are marked stale until revisited.
  void queryClient.invalidateQueries(
    { queryKey: ["data"] },
    { cancelRefetch: false },
  );
});
