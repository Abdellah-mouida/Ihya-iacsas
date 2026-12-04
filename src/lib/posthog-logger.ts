import { SeverityNumber, type Logger } from "@opentelemetry/api-logs";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  BatchLogRecordProcessor,
  LoggerProvider,
} from "@opentelemetry/sdk-logs";
import { parsePostHogConfig } from "./posthog-config";

type PostHogLoggerState = {
  provider: LoggerProvider;
  exporter: OTLPLogExporter;
  logger: Logger;
};

const globalForPostHogLogs = globalThis as unknown as {
  __ihyaaPostHogLoggerState?: PostHogLoggerState | null;
};

function getLoggerState(): PostHogLoggerState | null {
  if (globalForPostHogLogs.__ihyaaPostHogLoggerState !== undefined) {
    return globalForPostHogLogs.__ihyaaPostHogLoggerState;
  }

  const config = parsePostHogConfig(
    process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN,
    process.env.NEXT_PUBLIC_POSTHOG_HOST,
  );
  if (!config) {
    globalForPostHogLogs.__ihyaaPostHogLoggerState = null;
    return null;
  }

  const exporter = new OTLPLogExporter({
    url: `${config.host}/i/v1/logs`,
    headers: {
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/json",
    },
  });

  const provider = new LoggerProvider({
    resource: resourceFromAttributes({
      "service.name": "ihyaa-community-website",
    }),
    processors: [new BatchLogRecordProcessor({ exporter })],
  });

  const state: PostHogLoggerState = {
    provider,
    exporter,
    logger: provider.getLogger("ihyaa-community-posthog"),
  };
  globalForPostHogLogs.__ihyaaPostHogLoggerState = state;
  return state;
}

export function emitPostHogLog(record: {
  body: string;
  severityNumber?: SeverityNumber;
  attributes?: Record<string, string | number | boolean>;
}): boolean {
  try {
    const state = getLoggerState();
    if (!state) return false;
    state.logger.emit({
      body: record.body,
      severityNumber: record.severityNumber ?? SeverityNumber.INFO,
      attributes: record.attributes,
    });
    return true;
  } catch {
    return false;
  }
}

export async function flushPostHogLogs(timeoutMs = 1500): Promise<void> {
  const state = getLoggerState();
  if (!state) return;

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.all([state.provider.forceFlush(), state.exporter.forceFlush()]),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
      }),
    ]);
  } catch {
    // Telemetry failures must never break application requests.
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function shutdownPostHogLogs(): Promise<void> {
  const state = globalForPostHogLogs.__ihyaaPostHogLoggerState;
  if (!state) return;
  try {
    await state.provider.shutdown();
  } catch {}
}

export async function logBookingCreated(data: {
  bookingStatus: string;
  eventId: string;
}): Promise<void> {
  const emitted = emitPostHogLog({
    body: "Authenticated booking created",
    severityNumber: SeverityNumber.INFO,
    attributes: {
      booking_status: data.bookingStatus,
      event_id: data.eventId,
    },
  });
  if (emitted) {
    await flushPostHogLogs();
  }
}

// Helper exposed for tests so cached state can be reset between env test cases.
export function __resetPostHogLoggerForTest(): void {
  globalForPostHogLogs.__ihyaaPostHogLoggerState = undefined;
}
