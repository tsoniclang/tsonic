class Source { text: string; constructor(text: string) { this.text = text; } }
function read(source: Source): borrow<string | null, source> { return source.text; }
export function run(): string { const source = new Source("a"); const q: borrow<string | null> = read(source); return q ?? "no"; }