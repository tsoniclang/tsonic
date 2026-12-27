import { get, record, drain } from "g";
export function run(): int32 {
    const f = get();
    const outer = (): void => { record(2); };
    const g = f(outer);
    const first = drain();
    g(() => { record(3); });
    return 10 * first + drain();
}