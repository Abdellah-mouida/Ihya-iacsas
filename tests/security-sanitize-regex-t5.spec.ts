import { expect, test } from "@playwright/test";

import { sanitizePlainText } from "../src/lib/services/users";

test.describe("19-T5: Linear-time HTML/script sanitization against ReDoS", () => {
  test("sanitizePlainText strips script, style, and HTML tags in linear time on pathological input", () => {
    expect(
      sanitizePlainText('Hello <script>alert(1)</script><style>body{display:none}</style><b>World</b>!'),
    ).toBe("Hello World!");

    for (const prefix of ["<script<", "<script ", "<style>"]) {
      const pathological = prefix.repeat(8000) + "safe";
      const start = performance.now();
      const result = sanitizePlainText(pathological);
      const elapsedMs = performance.now() - start;

      expect(elapsedMs).toBeLessThan(100);
      expect(result).toContain("safe");
    }
  });
});
