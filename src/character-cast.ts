export interface CharacterBrief {
  name: string;
  aliases: string[];
  reminder: string;
  mentioned: boolean;
}

export function parseCast(raw: unknown): CharacterBrief[] {
  if (typeof raw !== 'string' || !raw) return [];
  try {
    const rows: unknown = JSON.parse(raw);
    if (!Array.isArray(rows)) return [];
    return rows.filter((value: unknown): value is CharacterBrief => {
      const row = value as Partial<CharacterBrief> | null;
      return typeof row?.name === 'string' && row.name.length > 0 &&
        typeof row.reminder === 'string' && row.reminder.length > 0 &&
        typeof row.mentioned === 'boolean' && Array.isArray(row.aliases) &&
        row.aliases.every(alias => typeof alias === 'string');
    });
  } catch {
    return [];
  }
}
