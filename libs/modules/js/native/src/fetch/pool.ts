import type { Connection } from "common:network/connection";
import { checkout as take, store as save, fetchPool } from "common:network/pool";

export function checkout(key: string): Connection | null {
    return take(fetchPool(), key);
}

export function store(key: string, connection: Connection): void {
    save(fetchPool(), key, connection);
}
