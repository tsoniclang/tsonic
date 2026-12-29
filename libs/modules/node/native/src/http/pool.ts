import { Rc } from "common:rc";
import { Manager, unlimited } from "common:network/agent";
import type { AgentOptions } from "../http";

export function createAgent(options: AgentOptions): Rc<Manager> {
    const order = options.scheduling ?? "lifo";
    if (order !== "lifo" && order !== "fifo") {
        throw new Error("ERR_INVALID_ARG_VALUE: Expected lifo or fifo scheduling");
    }
    const total = options.maxTotalSockets ?? unlimited;
    if (total === 0) {
        throw new Error("ERR_OUT_OF_RANGE: Expected a positive maxTotalSockets");
    }
    const free = options.maxFreeSockets ?? 256;
    const perKey = options.maxSockets ?? unlimited;
    return new Rc<Manager>(
        new Manager(
            options.keepAlive ?? false,
            options.keepAliveMsecs ?? 1000,
            perKey === 0 ? unlimited : perKey,
            total,
            free === 0 ? 256 : free,
            options.timeout ?? 0,
            order === "lifo",
        ),
    );
}
