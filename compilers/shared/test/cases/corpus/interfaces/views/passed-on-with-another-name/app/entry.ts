import { Row } from "./names.ts";
class Two implements Row<int32> { width(): uint32 { return 2; } }
function total(items: Row<int32>): uint32 { return items.width(); }
export function main(): void { const all = total(new Two()); }
