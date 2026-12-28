import { takeIdle, saveIdle } from "platform:network/pool";
import { Connection } from "common:network/connection";
import type { NativePool } from "./context";

export function checkout(pool: NativePool, key: string): Connection | null {
    while (true) {
        const socket = takeIdle(pool, key);
        if (socket === null) return null;
        const connection = Connection.restore(socket);
        if (connection.idle()) return move(connection);
        connection.abort();
    }
}

export function store(pool: NativePool, key: string, connection: Connection): void {
    const socket = connection.detach();
    if (socket !== null) saveIdle(pool, key, socket);
}
