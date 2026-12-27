function end(): never { throw new Error("no split"); }
export function run(): string {
    const values: int32[] = [2];
    try { const [first] = values.split(end()); }
    catch (e) { return e.message; }
}