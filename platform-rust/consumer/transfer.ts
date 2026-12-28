import { watchPort } from "./bridge/transfer";
import { WatchState, watchOpen as register } from "./bridge/watch";

export { open, adoptParent } from "./bridge/transfer";
export { channelPair, sendHandles, receiveHandles } from "./bridge/rights";
export type { Packet } from "./bridge/rights";
export { WatchState, watchNext } from "./bridge/watch";
export type { WatchRecord } from "./bridge/watch";

export type WatchTransfer = { state: WatchState, port: int32 };

export function watchOpen(path: string, name: string, recursive: boolean): WatchTransfer {
    const state = register(path, name, recursive);
    const port = watchPort(state);
    return { state: move(state), port };
}
