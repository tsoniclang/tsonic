import { Endpoint } from "../io";
import { WatchState, WatchRecord, watchOpen as register, watchNext as poll, watchPort } from "../bridge/watch";

export type { WatchRecord } from "../bridge/watch";

export class Watch {
    readonly state: WatchState;
    readonly port: Endpoint;

    constructor(state: owned<WatchState>, port: Endpoint) {
        this.state = move(state);
        this.port = port;
    }
}

export function watchOpen(path: string, name: string, recursive: boolean): Watch {
    const state = register(path, name, recursive);
    const port = watchPort(state);
    return new Watch(move(state), port);
}

export function watchNext(source: Watch): WatchRecord | null {
    return poll(source.state);
}
