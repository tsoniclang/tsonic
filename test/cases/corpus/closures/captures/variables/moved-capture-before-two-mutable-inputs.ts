class R { n: int32; constructor() { this.n = 1; } @drop end(this: mut<R>): void {} }
function eat(r: owned<R>): void {}
function change(n: mut<int32>, f: mut<() => void>): void { f(); n += 1; }
export function run(x: mut<int32>, y: mut<int32>): void {
    let r = new R();
    eat(move(r));
    let outer = (): void => { let inner = (): void => { x = r.n; }; };
    change(y, outer);
}
