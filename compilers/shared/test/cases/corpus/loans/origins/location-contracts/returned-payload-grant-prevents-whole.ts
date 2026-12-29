
function clear(v: mut<int32 | null>): void { v = null; }
function inc(v: mut<int32>): void { v += 1; }
function edit(v: mut<int32>): mut<int32> { return v; }
function f(x: mut<int32 | null>): void {
        if (x === null) return;
        let child: mut<int32> = edit(x);
        clear(x);
        inc(child);
    }export function main(): void {}