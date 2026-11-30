/** Why a request to the outside world did not produce a body. */
export type OutboundFailure =
  'invalid_url' | 'blocked_address' | 'too_many_redirects' | 'bad_status' | 'timeout' | 'network';

export class OutboundError extends Error {
  constructor(
    readonly reason: OutboundFailure,
    detail?: string,
  ) {
    super(detail ? `${reason}: ${detail}` : reason);
  }
}

export interface OutboundRequest {
  /** The whole exchange, redirects included, must finish inside this time. */
  timeoutMs: number;
  /** Bytes of decoded body to keep. Past it the download stops and the answer is marked `truncated`. */
  maxBytes: number;
  accept?: string;
  /**
   * Stop reading once `marker` has been seen `count` times: a feed with thousands of episodes is only
   * read as far as the newest ones.
   */
  stopAfter?: { marker: string; count: number };
}

export interface OutboundResponse {
  body: string;
  /** The body ends where a limit cut it, not where the document ends. */
  truncated: boolean;
  /** Where the body came from after redirects. */
  url: string;
}

/**
 * The only door from the API to hosts it does not control (the iTunes directory and podcast feeds).
 * It is a port: the application binds the guarded Node client, the e2e suite binds recorded fixtures.
 */
export abstract class OutboundHttp {
  abstract get(url: string, request: OutboundRequest): Promise<OutboundResponse>;
}
