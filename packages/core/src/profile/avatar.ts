export type AvatarStyle = 'animal' | 'food' | 'object';

const AVATARS: Record<AvatarStyle, readonly string[]> = {
  animal: ['🦊', '🐼', '🐨', '🐯', '🦁', '🐸', '🐙', '🦉'],
  food: ['🍜', '🍩', '🍣', '🍉', '🥐', '🍫', '🍵', '🥟'],
  object: ['🧭', '💡', '🧢', '🎧', '📷', '🪁', '🧩', '🔭'],
};

export function avatarFrom(
  seed: string,
  style: AvatarStyle,
  bg: string,
): { emoji: string; color: string } {
  let hash = 0;
  for (const char of seed) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  }
  const set = AVATARS[style];
  return { emoji: set[hash % set.length] ?? set[0] ?? '🦊', color: bg };
}
