type Bag = { a: string[]; b: int32 };
function fresh(): string[] { return ["new"]; }
export function run(p: mut<Bag>): string[] { return replace(p.a, fresh()); }