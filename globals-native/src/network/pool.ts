import { Connection, Idle } from "./connection";
import type { NativeSocket } from "./socket";
import type { NativeSession } from "./tls";

export declare class NativePool implements ImplicitlyCopyable {
    private constructor();
}

export declare function makeRoom(pool: NativePool, active: uint32): void;

declare class NativeIdle implements ImplicitlyCopyable {
    private constructor();
}

declare function takeIdle(pool: NativePool, key: string): NativeIdle | null;
declare function saveIdle(pool: NativePool, key: string, socket: NativeSocket, session: owned<NativeSession | null>): void;
declare function idleSocket(pair: NativeIdle): NativeSocket;
declare function idleSession(pair: NativeIdle): NativeSession | null;

export function checkout(pool: NativePool, key: string): Connection | null {
    while (true) {
        const pair = takeIdle(pool, key);
        if (pair === null) return null;
        const connection = Connection.restore(new Idle(idleSocket(pair), idleSession(pair)));
        if (connection.idle()) return move(connection);
        connection.abort();
    }
}

export function store(pool: NativePool, key: string, connection: Connection): void {
    const pair = connection.detach();
    if (pair !== null) saveIdle(pool, key, pair.socket, pair.session);
}
