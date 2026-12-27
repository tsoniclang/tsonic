class Name { text: string; constructor(text: string) { this.text = text; } }
function* names(): Sequence<Name> { yield new Name("a"); yield new Name("b"); }
export function run(): uint32 { let all: Name[] = []; for (const name of names()) all.add(move(name)); return all.count; }