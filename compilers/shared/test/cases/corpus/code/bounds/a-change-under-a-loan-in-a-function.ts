class Text { n: int32; constructor() { this.n = 1; } }
function see(x: Text): void {}
function made(): void { let l: Text[] = [new Text()]; for (const x of l) { l.clear(); see(x); } }
export function run(): void { return made(); }