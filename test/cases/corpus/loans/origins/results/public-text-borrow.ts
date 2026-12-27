export function first(words: string[]): borrow<string, words> { return words[0]; }
export function read(s: string): string { const words: string[] = [s]; return first(words); }