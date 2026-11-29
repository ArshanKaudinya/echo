/** Set by the proxy to the page being requested, so a page that finds the session invalid can come back to it after sign-in. Kept free of `server-only` so the proxy can read it too. */
export const REQUEST_PATH_HEADER = "x-echo-request-path";
