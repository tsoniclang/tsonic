import { Indexed } from "./names.ts";
export function main(): void { const items: int32[] = [1]; const seen: borrow<Indexed<int32>> = items; }