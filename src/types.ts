// ============ Client Types ============

export interface ClientOptions {
  /** Your API token from the Mailloop dashboard */
  apiKey: string;
  /** Base URL for the API (default: https://mailloop.io/api/v1) */
  baseUrl?: string;
  /** Request timeout in milliseconds (default: 30000) */
  timeout?: number;
}

// ============ Sandbox Types ============

export interface Sandbox {
  id: string;
  name: string;
  username: string;
  password: string;
  emailAddress: string;
  emailCount: number;
  isTemporary: boolean;
  deleteAfter: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSandboxParams {
  name: string;
}

export interface CreateTemporarySandboxParams {
  name?: string;
  /** Duration in seconds (max 60) */
  duration: number;
}

export interface UpdateSandboxParams {
  name?: string;
}

export interface SandboxListResponse {
  sandboxes: Sandbox[];
}

// ============ Email Types ============

export interface EmailSummary {
  id: string;
  from: string;
  to: string[];
  subject: string;
  /** First 128 characters of plain text body, whitespace normalized */
  preview: string;
  hasAttachments: boolean;
  receivedAt: string;
}

export interface EmailDetail {
  id: string;
  messageId: string;
  from: string;
  to: string[];
  cc: string[] | null;
  bcc: string[] | null;
  subject: string;
  text: string | null;
  html: string | null;
  headers: Record<string, string>;
  hasAttachments: boolean;
  attachments: EmailAttachment[];
  receivedAt: string;
}

export interface EmailAttachment {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  checksum: string;
}

export interface EmailListParams {
  /** Maximum number of emails to return (default 20, max 100) */
  limit?: number;
  /** Number of emails to skip */
  offset?: number;
  /** Return emails received after this email ID */
  after?: string;
}

export interface EmailListResponse {
  emails: EmailSummary[];
  total: number;
}

export interface WaitForEmailParams {
  /** Timeout in milliseconds (max 60000, default 30000) */
  timeout?: number;
  /** Filter by recipient address */
  to?: string;
  /** Filter by sender address */
  from?: string;
  /** Filter by subject (substring match) */
  subject?: string;
}

// ============ Send Email Types ============

export type TextAlign = 'left' | 'center' | 'right';
export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;
export type ButtonSize = 'small' | 'medium' | 'large';
export type ColorVariant = 'primary' | 'secondary' | 'success' | 'warning' | 'danger';

export interface ParagraphBlock {
  type: 'paragraph';
  content: string;
  align?: TextAlign;
  color?: string;
  fontSize?: number;
}

export interface HeadingBlock {
  type: 'heading';
  content: string;
  level?: HeadingLevel;
  align?: TextAlign;
  color?: string;
}

export interface ButtonBlock {
  type: 'button';
  text: string;
  href: string;
  align?: TextAlign;
  variant?: ColorVariant;
  size?: ButtonSize;
}

export interface ImageBlock {
  type: 'image';
  src: string;
  alt: string;
  href?: string;
  width?: number;
  height?: number;
  align?: TextAlign;
}

export interface SpacerBlock {
  type: 'spacer';
  height?: number;
}

export interface DividerBlock {
  type: 'divider';
  color?: string;
  thickness?: number;
}

export interface CodeBlock {
  type: 'code';
  content: string;
  language?: string;
}

export interface ListBlock {
  type: 'list';
  items: string[];
  ordered?: boolean;
}

export interface CalloutBlock {
  type: 'callout';
  content: string;
  variant?: ColorVariant;
  title?: string;
}

export type EmailBlockInput =
  | ParagraphBlock
  | HeadingBlock
  | ButtonBlock
  | ImageBlock
  | SpacerBlock
  | DividerBlock
  | CodeBlock
  | ListBlock
  | CalloutBlock;

export interface SocialLink {
  platform: string;
  /** Full URL. Required for custom platforms; optional for known platforms when handle is provided. */
  url?: string;
  /** Username/handle for known platforms (e.g. 'mailloop'). Mutually exclusive with url. */
  handle?: string;
  label?: string;
  iconUrl?: string;
}

export interface SendEmailLayoutConfig {
  primaryColor?: string;
  backgroundColor?: string;
  logoUrl?: string;
  logoHeight?: number;
  footerText?: string;
  fontFamily?: string;
  companyName?: string;
  socials?: SocialLink[];
}

export interface SendEmailParams {
  /** Sender email address */
  from: string;
  /** Recipient email addresses */
  to: string[];
  /** CC email addresses */
  cc?: string[];
  /** BCC email addresses */
  bcc?: string[];
  /** Reply-to email address */
  replyTo?: string;
  /** Email subject */
  subject: string;
  /** Preview text shown in email client inbox next to the subject line (not visible in email body). Recommended max ~100 characters. */
  preheader?: string;
  /** Content blocks that make up the email body */
  blocks: EmailBlockInput[];
  /** Optional layout configuration overrides */
  layout?: SendEmailLayoutConfig;
}

export interface SendEmailResponse {
  id: string;
  status: 'sent' | 'failed';
  from: string;
  to: string[];
  subject: string;
  sentAt: string;
}

// ============ Resend Destination Types ============

export interface Destination {
  id: string;
  email: string;
  label: string | null;
  /** `pending` until the recipient confirms; only `verified` can receive resends. */
  status: 'pending' | 'verified';
  /** `member` = a team member's own email (always available, not removable). */
  kind: 'member' | 'custom';
  removable: boolean;
  createdAt: string;
  verifiedAt: string | null;
}

export interface ResendQuota {
  /** Resends used in the current calendar month. */
  used: number;
  /** Monthly resend limit for the organization's plan. */
  limit: number;
  remaining: number;
  /** ISO timestamp when the quota resets (start of next month, UTC). */
  resetsAt: string;
}

export interface DestinationListResponse {
  destinations: Destination[];
  quota: ResendQuota;
}

export interface CreateDestinationParams {
  /** Real email address to add. */
  email: string;
  /** Optional friendly label, e.g. "QA Gmail Android". */
  label?: string;
}

export interface ResendEmailResponse {
  id: string;
  status: 'sent';
  toEmail: string;
  messageId: string | null;
}

// ============ Email Screenshot Types (beta) ============

export type ScreenshotTheme = 'light' | 'dark';

/**
 * One email client at one theme: what can be rendered, and the stored render
 * when there is one.
 */
export interface ScreenshotVariant {
  /** Client id to pass to `screenshots.create`, for example `gmail-web` */
  client: string;
  displayName: string;
  theme: ScreenshotTheme;
  device: 'phone' | 'desktop';
  /**
   * `A`, `B` or `B-`: how closely the render can follow the real client. Every
   * render runs in one browser engine standing in for the client's own, so read
   * this (and `engineMismatch`) before relying on the picture.
   */
  fidelityTier: string;
  /** The engine the real client lays the message out in */
  engine: string;
  /** The engine this render was produced in */
  engineRendered: string;
  engineMismatch: boolean;
  darkSupported: boolean;
  /** False when your plan does not include this client */
  available: boolean;
  /** True when a live stored render exists */
  rendered: boolean;
  /**
   * Signed link to the image. It works without an API key until
   * `urlExpiresAt` (30 minutes), so treat it as a secret. Call
   * `screenshots.list` again for a fresh link to the same stored render.
   */
  url: string | null;
  urlExpiresAt: string | null;
  /** Image size in raster pixels */
  width: number | null;
  height: number | null;
  /** Size in CSS pixels, which is what the client lays the message out at */
  cssWidth: number | null;
  cssHeight: number | null;
  renderedAt: string | null;
  /** When the stored image is deleted (seven days after the render) */
  expiresAt: string | null;
}

/** One email client of the catalogue returned by `screenshots.listClients` */
export interface EmailClient {
  /** Pass this as `client` to `screenshots.create` */
  id: string;
  displayName: string;
  /** Other names `screenshots.create` accepts for this client */
  aliases: string[];
  device: 'phone' | 'desktop';
  /** `A`, `B` or `B-`: how closely a render can follow the real client */
  fidelityTier: string;
  engine: string;
  engineRendered: string;
  engineMismatch: boolean;
  /** The client's window, in CSS pixels */
  windowWidth: number;
  /** The column the client gives the message, in CSS pixels */
  paneWidth: number;
  /** Whether a dark render can be asked for */
  darkSupported: boolean;
  /** False when your plan does not include this client */
  available: boolean;
}

export interface ScreenshotQuota {
  /** Previews used this calendar month */
  used: number;
  /** Previews included in the plan per month */
  limit: number;
  /** False when the plan has previews switched off */
  enabled: boolean;
}

export interface EmailScreenshots {
  emailId: string;
  plan: string;
  quota: ScreenshotQuota;
  /** Every client and theme you can ask for, light first then dark */
  variants: ScreenshotVariant[];
}

export interface EmailClientListResponse {
  plan: string;
  quota: ScreenshotQuota;
  clients: EmailClient[];
}

export interface CreateScreenshotParams {
  /** Client id from `screenshots.list`, for example `gmail-web` */
  client: string;
  /** Defaults to `light`. Dark is refused for a client whose `darkSupported` is false. */
  theme?: ScreenshotTheme;
  /**
   * Render again even though a stored render is still live. Spends a preview,
   * so leave it off unless the stored image no longer loads.
   */
  force?: boolean;
}


// ============ Error Types ============

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface ApiErrorResponse {
  error: ApiError;
}
