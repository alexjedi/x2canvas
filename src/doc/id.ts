export function createId(): string {
  const parts = crypto.getRandomValues(new Uint32Array(2));
  return parts[0].toString(36) + parts[1].toString(36);
}
