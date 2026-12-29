class View { text: borrow<string, text>; constructor(text: string) { this.text = text; } }
export function run(all: mut<View[]>): void { const s = "x"; all.push(new View(s)); }