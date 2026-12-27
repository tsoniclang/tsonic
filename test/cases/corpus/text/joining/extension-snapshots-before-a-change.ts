function change(value: mut<string>): string { value = "replacement"; return "tail"; }
export function run(piece: string): string { let text = piece; text = text + change(text); return text; }