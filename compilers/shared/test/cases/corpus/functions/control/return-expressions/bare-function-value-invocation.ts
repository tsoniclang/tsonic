function factory(): () => string { return provideIt; }
function provideIt(): string { return "ok"; }
export function run(): string {
    const f: () => string = factory();
    return f();
}