import { Endpoint } from "../io";
import { Watch, WatchRecord, watchOpen as register, watchNext as poll } from "../fs/watch";

export type { WatchRecord } from "../fs/watch";

export class WatchState {
    readonly source: Watch;

    constructor(source: owned<Watch>) { this.source = move(source); }
}

export function watchOpen(path: string, name: string, recursive: boolean): WatchState {
    return new WatchState(register(path, name, recursive));
}

export function watchPort(state: WatchState): Endpoint { return state.source.port; }

export function watchNext(state: WatchState): WatchRecord | null {
    return poll(state.source);
}

export function retireWatch(state: owned<WatchState>): void {
    // The removed registration ends here after the last poll returns.
}
