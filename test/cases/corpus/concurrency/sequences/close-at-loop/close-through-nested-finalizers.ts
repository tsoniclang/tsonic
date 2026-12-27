function step(i: int32, path: string): never { throw new Error(path + ":step"); }

function* items(mode: owned<int32>): Sequence<int32> {
    let path = "";
    try {
        for (let i: int32 = 0; i < 1; i = step(i, path)) {
            try {
                try { yield 1; } finally {
                    if (mode === 1) break;
                    if (mode === 2) return;
                    continue;
                }
            } finally { path += "outer"; }
        }
        throw new Error(path + ":after");
    } catch (e) { throw new Error("caught:" + e.message); }
}

export function run(mode: owned<int32>): string {
    try {
        for (const value of items(mode)) {
            if (value === 1) break;
        }
    } catch (e) { return e.message; }
    return "returned";
}