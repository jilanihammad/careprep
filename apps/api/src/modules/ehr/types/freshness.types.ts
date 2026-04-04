/**
 * Freshness envelope — wraps every EHR response with cache metadata.
 */

export interface FreshnessMeta {
  fetchedAt: string;
  staleAt: string;
  source: "cache" | "adapter";
  isStale: boolean;
}

export interface FreshnessEnvelope<T> {
  data: T;
  meta: FreshnessMeta;
}

/** Result for partial-load: each resource either succeeds or carries an error. */
export type ResourceResult<T> =
  | { ok: true; envelope: FreshnessEnvelope<T> }
  | { ok: false; error: string };
