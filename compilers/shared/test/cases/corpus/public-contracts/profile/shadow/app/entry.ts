import { amount as explicit } from "second";
function amount(): int32 { return 1; }
export function run(): int32 { return amount() * 100 + explicit() * 10 + scale(); }
