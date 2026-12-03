import { SeverityNumber } from "@opentelemetry/api-logs";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { BatchLogRecordProcessor, LoggerProvider } from "@opentelemetry/sdk-logs";

const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;

export const loggerProvider = token && host
  ? new LoggerProvider({
      resource: resourceFromAttributes({
        "service.name": "ihyaa-community-website",
      }),
      processors: [
        new BatchLogRecordProcessor({
          exporter: new OTLPLogExporter({
            url: `${host.replace(/\/$/, "")}/i/v1/logs`,
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
          }),
        }),
      ],
    })
  : null;

// This logger is intentionally not registered globally: only records emitted
// through it are exported to PostHog.
export const posthogLogger = loggerProvider?.getLogger("ihyaa-community-posthog");

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  if (!loggerProvider) {
    if (process.env.NODE_ENV !== "production") {
      const missingVariable = token
        ? "NEXT_PUBLIC_POSTHOG_HOST"
        : "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN";
      console.warn(
        `${missingVariable} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${missingVariable} is configured`,
      );
    }
    return;
  }

  posthogLogger?.emit({
    body: "PostHog log capture initialized",
    severityNumber: SeverityNumber.INFO,
    attributes: { component: "instrumentation" },
  });

  const { default: nodeProcess } = await import("node:process");
  nodeProcess.once("SIGTERM", () => {
    posthogLogger?.emit({
      body: "PostHog log capture shutting down",
      severityNumber: SeverityNumber.INFO,
      attributes: { component: "instrumentation" },
    });
    void loggerProvider.shutdown().catch(() => {});
  });
}
