export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { parsePostHogConfig } = await import("@/lib/posthog-config");
  const config = parsePostHogConfig(
    process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN,
    process.env.NEXT_PUBLIC_POSTHOG_HOST,
  );

  if (!config) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(
        "PostHog log capture disabled: NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN or NEXT_PUBLIC_POSTHOG_HOST is missing or invalid.",
      );
    }
    return;
  }

  const { emitPostHogLog, flushPostHogLogs, shutdownPostHogLogs } =
    await import("@/lib/posthog-logger");

  emitPostHogLog({
    body: "PostHog log capture initialized",
    attributes: { component: "instrumentation" },
  });
  await flushPostHogLogs();

  const proc = globalThis.process;
  if (typeof proc?.once === "function") {
    proc.once("SIGTERM", () => {
      emitPostHogLog({
        body: "PostHog log capture shutting down",
        attributes: { component: "instrumentation" },
      });
      void shutdownPostHogLogs();
    });
  }
}
