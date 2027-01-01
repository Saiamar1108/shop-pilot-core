/**
 * Puts the pieces a browser sends into one sentence. Some Android phones send everything
 * said so far each time ("Rahul", "Rahul two", "Rahul two atta"), so a piece that begins
 * with the one before it replaces it.
 */
export function joinHeard(pieces: string[]): string {
  const kept: string[] = [];
  for (const piece of pieces) {
    const text = piece.trim();
    if (!text) continue;
    const before = kept[kept.length - 1]?.toLowerCase();
    const now = text.toLowerCase();
    if (before !== undefined && (now === before || now.startsWith(`${before} `))) {
      kept[kept.length - 1] = text;
    } else kept.push(text);
  }
  return kept.join(" ");
}
