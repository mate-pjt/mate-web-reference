/** Preserve integer JSON tokens outside JavaScript's exact range before JSON.parse sees them.
 * Safe integers (IDs/counts/versions) keep their usual number type. Unsafe integers become strings.
 * Quoted content is copied verbatim; JSON.parse remains the syntax validator.
 */
export function parseLosslessJson<T = unknown>(source: string): T {
  let output = "", index = 0;
  while (index < source.length) {
    if (source[index] === '"') {
      const start = index++;
      while (index < source.length) {
        if (source[index] === "\\") { index += 2; continue; }
        if (source[index++] === '"') break;
      }
      output += source.slice(start, index);
      continue;
    }
    const token = source.slice(index).match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/)?.[0];
    if (token) {
      const integer = integerToken(token);
      output += integer !== null && (BigInt(integer) > BigInt(Number.MAX_SAFE_INTEGER) || BigInt(integer) < BigInt(Number.MIN_SAFE_INTEGER)) ? JSON.stringify(integer) : !Number.isFinite(Number(token)) ? JSON.stringify(token) : token;
      index += token.length;
    } else output += source[index++];
  }
  return JSON.parse(output) as T;
}

function integerToken(token: string): string | null {
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(token);
  if (!match) return null;
  const fraction = match[3] ?? "", exponent = Number(match[4] ?? 0) - fraction.length;
  const digits = match[2] + fraction;
  // Bound expansion; normal API money is at most 20 digits.
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 1000) return null;
  if (exponent < 0 && !/^0*$/.test(digits.slice(exponent))) return null;
  const whole = exponent >= 0 ? digits + "0".repeat(exponent) : digits.slice(0, exponent) || "0";
  return BigInt(match[1] + whole).toString();
}

export async function readLosslessJson<T = unknown>(response: Pick<Response, "text">): Promise<T> {
  return parseLosslessJson<T>(await response.text());
}
