import { Arc } from "common:arc";
export function run(): int32 {
    const value = new Arc<int32>(17);
    const weak = value.downgrade();
    const held = weak.upgrade();
    if (held === null) return 0;
    return held.value + value.value;
}