export function normalizeTerminalId(raw: string): string {
  const trimmed = raw.trim();
  const withoutPadding = trimmed.replace(/^0+/, '');
  return withoutPadding.length > 0 ? withoutPadding : '0';
}

export function terminalLabel(id: string, map: Readonly<Record<string, string>>): string {
  return map[id] ?? `Terminal ${id}`;
}
