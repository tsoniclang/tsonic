import { Stats } from "files";
function requireSendable<T extends Sendable>(x: T): void {}
export function run(): float64 {
    const a = new Stats("abc");
    requireSendable(a);
    return a.size();
}