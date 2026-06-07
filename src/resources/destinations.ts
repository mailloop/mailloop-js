/**
 * Destinations Resource
 * Manage the real email addresses an organization can resend captured emails
 * to. New addresses must be confirmed (a one-click link is emailed) before they
 * can receive resends, except addresses that already belong to a verified
 * account of an org member, which are auto-verified.
 */

import type { HttpClient } from '../http.js';
import type {
  CreateDestinationParams,
  Destination,
  DestinationListResponse,
} from '../types.js';

export class Destinations {
  constructor(private readonly http: HttpClient) {}

  /**
   * List destination addresses for your organization, plus the monthly
   * resend quota.
   *
   * @example
   * ```typescript
   * const { destinations, quota } = await client.destinations.list();
   * console.log(`${quota.remaining} of ${quota.limit} resends left`);
   * ```
   */
  async list(): Promise<DestinationListResponse> {
    return this.http.get<DestinationListResponse>('/destinations');
  }

  /**
   * Add a destination address. Returns the created destination — check
   * `status`: `verified` means it can receive resends immediately, `pending`
   * means a confirmation email was sent.
   */
  async create(params: CreateDestinationParams): Promise<Destination> {
    const res = await this.http.post<{ destination: Destination }>('/destinations', params);
    return res.destination;
  }

  /**
   * Remove a destination address.
   */
  async delete(id: string): Promise<void> {
    return this.http.delete(`/destinations/${encodeURIComponent(id)}`);
  }

  /**
   * Resend the confirmation email for a pending destination.
   */
  async resendConfirmation(id: string): Promise<Destination> {
    const res = await this.http.post<{ destination: Destination }>(
      `/destinations/${encodeURIComponent(id)}/resend-confirmation`
    );
    return res.destination;
  }
}
