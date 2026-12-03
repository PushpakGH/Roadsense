import React, { forwardRef } from "react";
import { Link as RouterLink } from "@tanstack/react-router";

let router;
export function attachRouter(value) {
  router = value;
}
export function destination(href) {
  const url = new URL(href, globalThis.location?.origin || "http://localhost");
  return {
    to: url.pathname,
    search: Object.fromEntries(url.searchParams),
    hash: url.hash.slice(1),
  };
}
export function navigate(href, options = {}) {
  return router.navigate({ ...destination(href), ...options });
}
export const Link = forwardRef(function Link({ href = "/", ...props }, ref) {
  if (!href.startsWith("/") || props.target || props.download)
    return <a ref={ref} href={href} {...props} />;
  return (
    <RouterLink
      ref={ref}
      {...destination(href)}
      preload={false}
      activeOptions={{ exact: true, includeSearch: false }}
      {...props}
    />
  );
});
