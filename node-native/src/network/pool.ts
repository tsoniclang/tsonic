import { Connection } from "./connection";
import type { NativeSocket } from "./socket";
import type { NativePool } from "./context";

declare function takeIdle(pool: NativePool, key: string): NativeSocket | null;
declare function saveIdle(pool: NativePool, key: string, socket: NativeSocket): void;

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
