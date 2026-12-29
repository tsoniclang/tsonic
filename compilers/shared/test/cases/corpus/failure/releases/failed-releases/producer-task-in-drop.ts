async function start(): Task<void> {}
class Bad {
    @drop end(this: mut<Bad>): void { const t = start(); }
}
function* f(xs: owned<Bad[]>): Sequence<int32> { yield 1; }
export function run(): void {
    for (const n of f([new Bad()])) { break; }
}
