/** Minimal `clsx`-alike so we don't need an extra dependency for conditional class joining. */
export type ClassValue = string | number | null | undefined | false | ClassValue[];

export function clsx(...values: ClassValue[]): string {
  const out: string[] = [];
  for (const value of values) {
    if (!value) continue;
    if (Array.isArray(value)) {
      const nested = clsx(...value);
      if (nested) out.push(nested);
    } else {
      out.push(String(value));
    }
  }
  return out.join(" ");
}
