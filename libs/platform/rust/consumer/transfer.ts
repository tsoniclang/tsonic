import { watchPort } from "./bridge/transfer";
import { WatchState, watchOpen as register } from "./bridge/watch";
import { Handle, Request, begin, numbers } from "./bridge/child";

export { open, adoptParent } from "./bridge/transfer";
export { signalSource } from "./bridge/signal";
export { channelPair, sendHandles, receiveHandles } from "./bridge/rights";
export type { Packet } from "./bridge/rights";
export { WatchState, watchNext } from "./bridge/watch";
export type { WatchRecord } from "./bridge/watch";

export type WatchTransfer = { state: WatchState; port: int32 };

export function watchOpen(path: string, name: string, recursive: boolean): WatchTransfer {
    const state = register(path, name, recursive);
    const port = watchPort(state);
    return { state: move(state), port };
}

export { Handle, signalChild, reapChild } from "./bridge/child";
export type Plan = Request;
export type Launch = {
    handle: Handle;
    pid: int32;
    exit: int32;
    input: int32 | null;
    output: int32 | null;
    error: int32 | null;
};

export function startChild(plan: owned<Plan>): Launch {
    const handle = begin(move(plan));
    const { pid, exit, input, output, error } = numbers(handle);
    return { handle: move(handle), pid, exit, input, output, error };
}
