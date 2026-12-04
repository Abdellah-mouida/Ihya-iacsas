import { initPostHogClient } from "@/lib/posthog-client";

if (typeof window !== "undefined") {
  void initPostHogClient();
}
