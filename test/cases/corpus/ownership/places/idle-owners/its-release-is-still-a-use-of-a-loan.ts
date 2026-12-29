class View implements Clone { n: borrow<int32, n>; constructor(n: int32) { this.n = n; } }
function hold<T extends Clone>(value: owned<T>, n: mut<int32>): void { n += 1; }
export function run(): void { let n = 1; hold(new View(n), n); }