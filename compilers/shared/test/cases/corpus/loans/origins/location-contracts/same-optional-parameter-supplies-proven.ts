
function clear(v: mut<int32 | null>): void { v = null; }
function inc(v: mut<int32>): void { v += 1; }
function edit(v: mut<int32>): mut<int32> { return v; }
function update(v: mut<int32 | null>): void {
        if (v !== null) inc(v);
        clear(v);
    }export function main(): void {}