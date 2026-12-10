/** 2-3 letters for an exercise that has no icon of its own: the initials of its words, or the start of a single word. */
export function abbreviation(name: string): string {
  const words = name.split(/[\s\-–/()]+/).filter((w) => /\p{L}/u.test(w))
  const letters = words.length > 1 ? words.slice(0, 3).map((w) => [...w][0]).join('') : [...(words[0] ?? '')].slice(0, 3).join('')
  return letters.toLocaleUpperCase()
}
