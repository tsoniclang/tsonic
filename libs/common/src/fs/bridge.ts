import { Send, Sync } from "lang:capabilities";
import type { Endpoint } from "platform:io";
import { duplicateDescriptor } from "platform:bridge/transfer";
import { Watch, type WatchRecord, watchOpen as register, watchNext as poll } from "./source";

export type { WatchRecord } from "./source";

export class WatchState implements Send, Sync {
    readonly source: Watch;

    constructor(source: owned<Watch>) {
        this.source = move(source);
    }
}

export function watchOpen(path: string, name: string, recursive: boolean): WatchState {
    return new WatchState(register(path, name, recursive));
}

export function watchPort(state: WatchState): Endpoint {
    return state.source.port;
}

export function watchDescriptor(state: WatchState): int32 {
    return duplicateDescriptor(state.source.port);
}

export function watchNext(state: WatchState): WatchRecord | null {
    return poll(state.source);
}

export function retireWatch(state: owned<WatchState>): void {
    // The removed registration ends here after the last poll returns.
}
