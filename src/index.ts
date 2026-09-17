/**
 * @mailloop/sdk
 * Official JavaScript/TypeScript SDK for the Mailloop email testing platform
 */

// Main client
export { MailloopClient } from "./client.js";

// Types
export type {
  ClientOptions,
  Sandbox,
  CreateSandboxParams,
  CreateTemporarySandboxParams,
  UpdateSandboxParams,
  SandboxListResponse,
  EmailSummary,
  EmailDetail,
  EmailAttachment,
  EmailListParams,
  EmailListResponse,
  WaitForEmailParams,
  SendEmailParams,
  SendEmailResponse,
  ResendEmailResponse,
  Destination,
  ResendQuota,
  DestinationListResponse,
  CreateDestinationParams,
  ScreenshotTheme,
  EmailClient,
  EmailClientListResponse,
  ScreenshotVariant,
  ScreenshotQuota,
  EmailScreenshots,
  CreateScreenshotParams,
  SendEmailLayoutConfig,
  SocialLink,
  EmailBlockInput,
  ParagraphBlock,
  HeadingBlock,
  ButtonBlock,
  ImageBlock,
  SpacerBlock,
  DividerBlock,
  CodeBlock,
  ListBlock,
  CalloutBlock,
  TextAlign,
  HeadingLevel,
  ButtonSize,
  ColorVariant,
  ApiError,
  ApiErrorResponse,
} from "./types.js";

// Errors
export {
  MailloopError,
  AuthenticationError,
  PermissionError,
  NotFoundError,
  RateLimitError,
  QuotaExceededError,
  TimeoutError,
  ValidationError,
} from "./errors.js";
