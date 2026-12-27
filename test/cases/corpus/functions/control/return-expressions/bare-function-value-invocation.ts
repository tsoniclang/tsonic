function factory(): () => string { return undefined; }
function undefined(): string { return "ok"; }
export function run(): string {
    const f: () => string = factory();
    return f();
}