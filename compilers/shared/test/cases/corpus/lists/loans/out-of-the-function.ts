class View { text: borrow<string, text>; constructor(text: string) { this.text = text; } }
export function run(text: string): View[] { let all: View[] = []; all.push(new View(text)); return move(all); }
export function other(text: string): borrow<string, text> { const all: View[] = [new View(text)]; return all[0].text; }