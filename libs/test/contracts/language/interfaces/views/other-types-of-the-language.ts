import { Map } from "common:collections";
interface Reading<T> { width(): uint32; by(position: uint32): borrow<T, this>; }
export function map(items: Map<string, int32>): void { const seen: borrow<Reading<string>> = items; }
export function text(items: string): void { const seen: borrow<Reading<uint32>> = items; }
