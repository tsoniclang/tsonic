import { Map } from "common:collections";
class Box<T> { items: Map<int32, T>[]; constructor() { this.items = [new Map<int32, T>()]; } }
export function run(a: owned<Box<() => int32>>, b: owned<Box<() => int32>>, first: boolean): Box<() => int32> { if (first) return move(a); return move(b); }