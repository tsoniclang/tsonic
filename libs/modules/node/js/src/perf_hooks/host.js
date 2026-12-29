import { monitorEventLoopDelay } from "perf_hooks";
import { coded } from "../events/transport.mjs";

export function monitorEventLoopDelayHandle(resolution) {
    try {
        return monitorEventLoopDelay({ resolution });
    } catch (error) {
        throw coded(error);
    }
}
