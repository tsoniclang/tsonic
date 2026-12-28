import { fetchPool } from "platform:fetch/pool";
import type { Connection } from "common:network/connection";
import { checkout as take, store as save } from "../network/pool";

export function checkout(key: string): Connection | null { return take(fetchPool(), key); }

export function store(key: string, connection: Connection): void { save(fetchPool(), key, connection); }
