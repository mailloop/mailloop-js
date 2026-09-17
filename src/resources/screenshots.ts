/**
 * Screenshots Resource (beta)
 * Render a captured email the way Gmail, Outlook and other clients show it,
 * and fetch the picture. Needs the `emails:screenshot` scope on the API key.
 *
 * Every render runs in one browser engine standing in for the client's own, so
 * read `fidelityTier` and `engineMismatch` on the result: a render is a guide
 * to what a client drops, clips or recolours, not a pixel match.
 */

import { MailloopError, RateLimitError } from '../errors.js';
import type { HttpClient } from '../http.js';
import type {
  CreateScreenshotParams,
  EmailClientListResponse,
  EmailScreenshots,
  ScreenshotVariant,
} from '../types.js';

// A render holds a browser tab until the picture is taken, which can take far
// longer than an ordinary API call.
const RENDER_TIMEOUT = 90000;
const DOWNLOAD_TIMEOUT = 30000;

// An organization renders one or two emails at a time (one on Free, two on a
// paid plan) and the renderer itself can be busy. Both clear within seconds, so
// `create` waits and tries again instead of failing a `Promise.all` over a
// handful of emails. Bounded, so a caller still gets an error in finite time.
const BUSY_RETRIES = 4;
const MAX_BUSY_WAIT_SECONDS = 30;

/** Seconds to wait when the refusal is one that clears by itself, else null. */
function busyRetryAfter(error: unknown): number | null {
  if (error instanceof RateLimitError && error.details?.code === 'CONCURRENCY_LIMIT') {
    return error.retryAfter || 10;
  }
  if (error instanceof MailloopError && error.code === 'RENDERER_BUSY') {
    const hinted = error.details?.retryAfter;
    return typeof hinted === 'number' && hinted > 0 ? hinted : 5;
  }
  return null;
}

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

export class Screenshots {
  constructor(private readonly http: HttpClient) {}

  /**
   * List the email clients you can render, with the fidelity tier of each and
   * what is left of this month's quota. Needs no email, so a test suite can
   * choose its client ids up front.
   *
   * @example
   * ```typescript
   * const { clients } = await client.screenshots.listClients();
   * const ids = clients.filter(c => c.available).map(c => c.id);
   * // ['gmail-web', 'gmail-android', 'outlook-com', ...]
   * ```
   */
  async listClients(): Promise<EmailClientListResponse> {
    return this.http.get<EmailClientListResponse>('/email-clients');
  }

  /**
   * List the clients and themes you can render for an email, which of them
   * already have a live stored render, and what is left of this month's quota.
   *
   * @example
   * ```typescript
   * const { variants, quota } = await client.screenshots.list(sandbox.id, email.id);
   * const renderable = variants.filter(v => v.available);
   * console.log(`${quota.limit - quota.used} previews left this month`);
   * ```
   */
  async list(sandboxId: string, emailId: string): Promise<EmailScreenshots> {
    return this.http.get<EmailScreenshots>(this.path(sandboxId, emailId));
  }

  /**
   * Render an email in one client and theme and return the stored render with
   * a signed link to the image.
   *
   * One client in one theme is one preview against the monthly quota. A render
   * is stored for seven days: asking again for the same client and theme
   * returns the stored picture and costs nothing, unless `force` is set.
   *
   * Renders are limited to one at a time per organization on the Free plan and
   * two or more on a paid plan. Calls over that wait their turn on the server, and this
   * method retries a few times when told to come back, so rendering several
   * emails with `Promise.all` works; it just runs two at a time.
   *
   * @throws QuotaExceededError when this month's previews are used up
   * @throws PermissionError on the Free plan until an email address of the
   *   organization is confirmed (`EMAIL_NOT_VERIFIED`)
   * @throws RateLimitError over the plan's renders a minute for the organization
   * @throws ValidationError for a client you cannot render (`UNKNOWN_CLIENT`),
   *   an email with no HTML part (`NO_HTML`) or over 2 MB of HTML (`TOO_LARGE`)
   * @throws MailloopError with code `PLAN_UPGRADE_REQUIRED` when the plan does
   *   not include the client, `RENDER_FAILED` when the render failed
   *
   * @example
   * ```typescript
   * const email = await client.emails.waitFor(sandbox.id, { subject: 'Welcome' });
   * const shot = await client.screenshots.create(sandbox.id, email.id, {
   *   client: 'gmail-web',
   * });
   * console.log(shot.url, shot.fidelityTier);
   * ```
   */
  async create(
    sandboxId: string,
    emailId: string,
    params: CreateScreenshotParams
  ): Promise<ScreenshotVariant> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.http.post<ScreenshotVariant>(this.path(sandboxId, emailId), params, {
          timeout: RENDER_TIMEOUT,
        });
      } catch (error) {
        const wait = busyRetryAfter(error);
        if (wait === null || attempt >= BUSY_RETRIES) throw error;
        await sleep(Math.min(wait, MAX_BUSY_WAIT_SECONDS) * 1000);
      }
    }
  }

  /**
   * Download the image of a rendered variant (or of a signed `url`) as bytes,
   * for saving next to a test report or comparing against a baseline.
   *
   * The signed link is its own credential, so the API key is not sent with
   * this request.
   *
   * @example
   * ```typescript
   * import { writeFile } from 'node:fs/promises';
   *
   * const shot = await client.screenshots.create(sandbox.id, email.id, { client: 'gmail-web' });
   * await writeFile('welcome-gmail.png', await client.screenshots.download(shot));
   * ```
   */
  async download(variant: Pick<ScreenshotVariant, 'url'> | string): Promise<Uint8Array> {
    const url = typeof variant === 'string' ? variant : variant.url;
    if (!url) {
      throw new MailloopError(
        'This variant has no stored render yet. Call screenshots.create first.',
        'NOT_RENDERED'
      );
    }

    let response: Response;
    try {
      // Plain fetch on purpose: the storage host must never see the API key.
      // With a deadline of its own, since it does not go through HttpClient's.
      response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT) });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'TimeoutError') {
        throw new MailloopError('Downloading the screenshot timed out', 'TIMEOUT');
      }
      throw new MailloopError('Network error: unable to download the screenshot', 'NETWORK_ERROR');
    }
    if (!response.ok) {
      throw new MailloopError(
        response.status === 403 || response.status === 404
          ? 'The screenshot link has expired or the stored render is gone. Call screenshots.list for a fresh link, or screenshots.create with force.'
          : `Screenshot download failed with HTTP ${response.status}`,
        'DOWNLOAD_FAILED',
        response.status
      );
    }
    return new Uint8Array(await response.arrayBuffer());
  }

  private path(sandboxId: string, emailId: string): string {
    return `/sandboxes/${encodeURIComponent(sandboxId)}/emails/${encodeURIComponent(emailId)}/screenshots`;
  }
}
