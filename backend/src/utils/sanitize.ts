export function sanitizeText(input: string): string {
  return (
    input
      .replace(/<[^>]*>/g, " ")
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001F\u007F]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
}
