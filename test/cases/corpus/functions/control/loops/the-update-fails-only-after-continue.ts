function stop(): never { throw new Error("update"); }
export function run(skip: boolean): int32 {
    for (;; stop()) { if (skip) break; continue; }
    return 5;
}