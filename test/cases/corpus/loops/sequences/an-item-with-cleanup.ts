class File { name: string; constructor(name: string) { this.name = name; } @drop close(this: mut<File>): void {} }
function* files(): Sequence<File> { yield new File("a"); yield new File("b"); }
export function run(): uint32 { let count: uint32 = 0; for (const file of files()) { if (file.name === "b") break; count = count + 1; } return count; }