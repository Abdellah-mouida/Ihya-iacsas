export function isTestEmailRecipient(to: string): boolean {
  const clean = to.trim().toLowerCase();
  return clean.endsWith("@example.test") || clean.endsWith(".example.test");
}

export function isEmailSuppressedForTestMode(): boolean {
  return (
    process.env.NODE_ENV === "test" ||
    process.env.PLAYWRIGHT_TEST === "1" ||
    process.env.PLAYWRIGHT_TEST === "true" ||
    process.env.IHYAA_TEST_MODE === "1" ||
    Boolean(process.env.PLAYWRIGHT_WORKER_INDEX || process.env.TEST_WORKER_INDEX)
  );
}

export function shouldBlockOutboundEmail(to: string): boolean {
  if (process.env.IHYAA_ALLOW_MOCK_EMAIL === "1") {
    return false;
  }
  return isTestEmailRecipient(to) || isEmailSuppressedForTestMode();
}
