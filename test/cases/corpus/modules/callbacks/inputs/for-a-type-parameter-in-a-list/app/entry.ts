import { all } from "g";
export function f(): void { all<() => void>([() => { }]); all<int32>([1]); }