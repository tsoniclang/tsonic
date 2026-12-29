import { get, record, drain } from "g";
export function run(): int32 {
    const f = get<int32>();
    f(8, () => { record(2); });
    return drain();
}