import { useSelector } from "react-redux";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api, errorText } from "../data.js";
import {
  sessionOptions,
  requestOptions,
  queryClient,
  isPrivate,
} from "./queries.js";

export const useLocale = () =>
  useSelector((state) => state.preferences.language);
export const useSession = () => useQuery(sessionOptions);
export function useData(path, {refetchInterval=false}={}) {
  useLocale();
  const session = useSession();
  const userId = session.data?.user?.id;
  const query = useQuery({
    ...requestOptions(path, userId),
    enabled: Boolean(path) && (!isPrivate(path) || Boolean(userId)),
    refetchInterval,
  });
  return {
    ...query,
    loading: query.isLoading,
    error: query.error ? errorText(query.error) : null,
    refetch: query.refetch,
  };
}
export function useApiMutation() {
  return useMutation({
    mutationFn: ({ path, method = "POST", body }) => api(path, method, body),
  });
}
export function refreshData() {
  return queryClient.invalidateQueries(
    { queryKey: ["data"] },
    { cancelRefetch: false },
  );
}
