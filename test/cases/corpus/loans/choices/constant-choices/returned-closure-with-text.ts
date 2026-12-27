const fallback = "this text stays alive after the caller ends";
function make(): () => string {
    const copy = fallback;
    return move(() => copy);
}
export function run(): string {
    const first = make();
    const second = make();
    return second() + ":" + first();
}