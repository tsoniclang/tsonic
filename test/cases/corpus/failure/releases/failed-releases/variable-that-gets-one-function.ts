class Ticket { constructor() {} @finish end(this: owned<Ticket>): void {} }
export function run(c: boolean): int32 { const t = new Ticket(); { let g: () => int32; if (c) g = () => 1; else return end(move(t), 2); } move(t).end(); return 1; }
function end(t: owned<Ticket>, n: int32): int32 { move(t).end(); return n; }