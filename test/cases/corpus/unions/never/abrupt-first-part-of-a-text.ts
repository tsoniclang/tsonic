function first(): never { throw new Error("first"); }
function second(): string { throw new Error("second"); }
export function run(): string {
    try { return first() + second(); }
    catch (e) { return e.message; }
}