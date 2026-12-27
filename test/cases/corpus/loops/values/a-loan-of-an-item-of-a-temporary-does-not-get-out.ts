class Name { text: string; constructor(text: string) { this.text = text; } }
function made(): Name[] { return []; }
export function run(other: Name): borrow<Name, other> { for (const name of made()) return name; return other; }