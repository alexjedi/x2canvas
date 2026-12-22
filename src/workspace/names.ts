export function changedName(next: string, current: string): string {
  const name = next.trim();
  return name !== current ? name : "";
}
