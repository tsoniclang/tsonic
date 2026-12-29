import { Map } from "common:collections";
class Box<T> { items: Map<string, T>; constructor() { this.items = new Map<string, T>(); } }
export function quiet(all: mut<Box<int32>[]>): int32 { try { all.clear(); return 1; } catch (e) {} }
export function fails(all: mut<Box<Task<void>>[]>): int32 { try { all.clear(); return 1; } catch (e) {} }