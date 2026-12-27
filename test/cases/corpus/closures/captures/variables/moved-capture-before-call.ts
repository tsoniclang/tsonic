class R { n: int32; constructor() { this.n = 1; } @drop end(this: mut<R>): void {} }
function eat(r: owned<R>): void {}
function twice(f: mut<() => void>): void { f(); f(); }
export function run(x: mut<int32>, y: mut<int32>): void {
    let r = new R();
    eat(move(r));
    let outer = (): void => { let inner = (): void => { r.n = 1; }; };
    twice(outer);
}
