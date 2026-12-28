import type { Connection } from "../network/connection";
import { NativePool, checkout as take, store as save } from "../network/pool";

declare function fetchPool(): NativePool;

export function checkout(key: string): Connection | null { return take(fetchPool(), key); }

export function store(key: string, connection: Connection): void { save(fetchPool(), key, connection); }
