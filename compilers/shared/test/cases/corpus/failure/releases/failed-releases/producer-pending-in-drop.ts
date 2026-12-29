import { later } from "./turn";
async function start(): Task<void> { await later(); }
class Bad {
    @drop end(this: mut<Bad>): void { const t = start(); }
}
function* f(xs: owned<Bad[]>): Sequence<int32> { yield 1; }
export function run(): void {
    for (const n of f([new Bad()])) { break; }
}
