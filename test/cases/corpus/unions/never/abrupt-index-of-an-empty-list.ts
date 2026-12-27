function index(): never { throw new Error("no index"); }
export function run(): int32 {
    const items: int32[] = [];
    try { return items[index()]; }
    catch (e) { return e.message === "no index" ? 1 : 0; }
}