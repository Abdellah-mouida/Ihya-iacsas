export function JsonLd({
  data,
  nonce,
}: {
  data: Record<string, unknown> | Array<Record<string, unknown>>;
  nonce?: string;
}) {
  const serialized = JSON.stringify(data).replace(/</g, "\\u003c");
  return (
    <script
      type="application/ld+json"
      nonce={nonce}
      dangerouslySetInnerHTML={{ __html: serialized }}
    />
  );
}
