# @mailloop/sdk

Official JavaScript/TypeScript SDK for [Mailloop](https://mailloop.io), an SMTP sandbox for testing transactional email. Point your app's SMTP settings at a sandbox and every email it sends is caught in a test inbox instead of being delivered. From a test you can wait for the email, assert on its subject, links and one-time codes, and screenshot it the way Gmail or Outlook shows it.

It works like Mailtrap or Mailpit, hosted, and adds an OAuth [MCP server](https://mailloop.io/mcp) so a coding agent can run the same checks. This package is the API client for your own test suite (Vitest, Jest, Playwright, Cypress).

## Installation

```bash
npm install @mailloop/sdk
# or
yarn add @mailloop/sdk
# or
bun add @mailloop/sdk
```

## Quick Start

```typescript
import { MailloopClient } from '@mailloop/sdk';

const client = new MailloopClient({
  apiKey: 'ml_live_your_api_key_here'
});

// Create a sandbox
const sandbox = await client.sandboxes.create({ name: 'my-test' });
console.log(`Sandbox email: ${sandbox.emailAddress}`);

// Wait for an email to arrive
const email = await client.emails.waitFor(sandbox.id, {
  timeout: 30000,
  from: 'noreply@myapp.com'
});
console.log(`Received: ${email.subject}`);

// Clean up
await client.sandboxes.delete(sandbox.id);
```

## Features

- Full TypeScript support with complete type definitions
- Dual ESM and CommonJS builds
- Zero dependencies (uses native `fetch`)
- Long-polling email waiting with configurable timeouts
- Temporary sandboxes with auto-cleanup
- Email client screenshots (Gmail, Outlook, Apple Mail and more, desktop and mobile,  light and dark), in beta

## API Reference

### MailloopClient

Create a client instance:

```typescript
const client = new MailloopClient({
  apiKey: 'ml_live_...',     // Required: Your API token
  baseUrl: 'https://...',    // Optional: Custom API URL
  timeout: 30000             // Optional: Request timeout in ms (default: 30000)
});
```

### Sandboxes

#### List sandboxes

```typescript
const { sandboxes } = await client.sandboxes.list();
```

#### Create a sandbox

```typescript
const sandbox = await client.sandboxes.create({
  name: 'my-sandbox'
});
```

#### Create a temporary sandbox

Temporary sandboxes auto-delete after the specified duration (max 60 seconds):

```typescript
const sandbox = await client.sandboxes.createTemporary({
  duration: 30,  // Deletes after 30 seconds
  name: 'temp-test'
});
```

#### Get a sandbox

```typescript
const sandbox = await client.sandboxes.get('sandbox-id');
```

#### Update a sandbox

```typescript
const sandbox = await client.sandboxes.update('sandbox-id', {
  name: 'new-name'
});
```

#### Delete a sandbox

```typescript
await client.sandboxes.delete('sandbox-id');
```

### Emails

#### List emails in a sandbox

```typescript
const { emails, total } = await client.emails.list('sandbox-id', {
  limit: 20,   // Optional: Max emails to return (default: 20, max: 100)
  offset: 0,   // Optional: Number of emails to skip
  after: 'id'  // Optional: Return emails after this ID
});
```

#### Get email details

```typescript
const email = await client.emails.get('sandbox-id', 'email-id');
console.log(email.html);
console.log(email.attachments);
```

#### Wait for an email

Poll until an email arrives or timeout is reached:

```typescript
try {
  const email = await client.emails.waitFor('sandbox-id', {
    timeout: 30000,      // Optional: Max wait time in ms (default: 30000, max: 60000)
    from: 'sender@...',  // Optional: Filter by sender
    to: 'recipient@...', // Optional: Filter by recipient
    subject: 'Reset'     // Optional: Filter by subject substring
  });
} catch (error) {
  if (error instanceof TimeoutError) {
    console.log('No email received within timeout');
  }
}
```

### Screenshots (beta)

Render a captured email the way a real email client shows it. Needs the `emails:screenshot` scope on the API key.

Every render runs in one browser engine standing in for the client's own. Read `fidelityTier` and `engineMismatch` on the result: a render is a guide to what a client drops, clips or recolours, not a pixel match.

#### List the email clients

```typescript
const { clients, quota } = await client.screenshots.listClients();

const ids = clients.filter(c => c.available).map(c => c.id);
// ['gmail-web', 'gmail-android', 'outlook-com', ...]
```

Needs no email, so you can choose client ids up front. `available` is false for a client your plan does not include.

#### List what is rendered for an email

```typescript
const { variants, quota } = await client.screenshots.list('sandbox-id', 'email-id');

for (const v of variants.filter(v => v.available)) {
  console.log(v.client, v.theme, v.fidelityTier, v.rendered ? v.url : 'not rendered yet');
}
console.log(`${quota.limit - quota.used} previews left this month`);
```

#### Render one client

```typescript
const shot = await client.screenshots.create('sandbox-id', 'email-id', {
  client: 'gmail-web',  // An id from screenshots.list
  theme: 'light',       // Optional: 'light' (default) or 'dark'
  force: false          // Optional: render again although a stored render is live
});

console.log(shot.url);        // Signed link, works without an API key for 30 minutes
console.log(shot.expiresAt);  // The stored image lives seven days
```

One client in one theme is one preview against your monthly quota. Asking again for the same client and theme within seven days returns the stored render and costs nothing. Renders a minute depend on the plan (5 on Free, 20 on Basic, 60 on Pro).

An organization renders one email at a time on the Free plan and two or more on a paid plan. Extra calls wait their turn, and `create` retries when the server says to come back, so this works and runs a couple at a time:

```typescript
const shots = await Promise.all(
  emails.map(e => client.screenshots.create(sandbox.id, e.id, { client: 'gmail-web' }))
);
```

When the organization's renders stay busy, `create` gives up after a few retries, which can take a couple of minutes. Give a test that renders a batch a timeout to match, or render the batch one after another.

The Free plan renders only after an email address on the account is confirmed.

#### Save the image

```typescript
import { writeFile } from 'node:fs/promises';

const bytes = await client.screenshots.download(shot);
await writeFile('welcome-gmail.png', bytes);
```

The signed link is its own credential, so `download` does not send your API key to the storage host. Links expire after 30 minutes; call `screenshots.list` for a fresh one.

## Error Handling

The SDK throws typed errors for different failure scenarios:

```typescript
import {
  MailloopError,
  AuthenticationError,
  PermissionError,
  NotFoundError,
  RateLimitError,
  QuotaExceededError,
  TimeoutError,
  ValidationError
} from '@mailloop/sdk';

try {
  const email = await client.emails.waitFor('sandbox-id');
} catch (error) {
  if (error instanceof AuthenticationError) {
    // Invalid or expired API token
  } else if (error instanceof PermissionError) {
    // Token lacks required permissions
  } else if (error instanceof NotFoundError) {
    // Sandbox or email not found
  } else if (error instanceof RateLimitError) {
    // Rate limit exceeded, retry after error.retryAfter seconds
  } else if (error instanceof QuotaExceededError) {
    // A monthly quota (for example screenshot previews) is used up; waiting does not help
  } else if (error instanceof TimeoutError) {
    // No email received within timeout
  } else if (error instanceof ValidationError) {
    // Invalid request parameters
  }
}
```

## License

MIT
