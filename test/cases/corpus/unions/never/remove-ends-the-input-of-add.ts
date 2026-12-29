function transfer(to: mut<int32[]>, from: mut<never[]>): void {
    to.push(from.remove(0));
}
export function run(): string {
    let to: int32[] = [6];
    let from: never[] = [];
    try { transfer(to, from); }
    catch (e) { if (to.len() === 1 && to[0] === 6) return e.message; }
    return "changed";
}