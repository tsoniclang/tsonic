import { Map } from "common:collections";
class Cache<T extends Clone> { all: Map<string, T>; constructor() { this.all = new Map<string, T>(); } take(this: mut<Cache<T>>): T | null { return this.all.remove("a"); } }
export function run(): void { let c = new Cache<int32 | null>(); c.take(); }