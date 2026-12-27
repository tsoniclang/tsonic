function compute(): boolean {
    let seen = new Set<string>();
    seen.add("first");
    const old = replace(seen, new Set<string>());
    return old.has("first") && !seen.has("first");
}
const result = compute();
export function run(): boolean { return result; }
export function direct(): boolean { return compute(); }