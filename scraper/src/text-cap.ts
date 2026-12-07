// Hard safety cap on page text sent to the LLM (list and detail stage).

/** No LLM call ever gets more page text than this. */
export const MAX_LLM_TEXT_CHARS = 60_000;

/** Keeps the start of text, at most min(max, MAX_LLM_TEXT_CHARS) chars. */
export function capText(
  text: string,
  max = MAX_LLM_TEXT_CHARS,
): { text: string; truncated: boolean; originalLength: number; limit: number } {
  const limit = Math.min(max, MAX_LLM_TEXT_CHARS);
  const truncated = text.length > limit;
  return { text: truncated ? text.slice(0, limit) : text, truncated, originalLength: text.length, limit };
}
