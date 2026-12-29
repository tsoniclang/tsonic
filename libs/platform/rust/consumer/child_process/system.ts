import { Endpoint } from "../io";
import { Handle, begin, ports } from "../bridge/child";
import { Plan, channelLease, request } from "./plan";

export { Handle, signalChild, reapChild } from "../bridge/child";
export type { Plan } from "./plan";
export type Launch = {
    handle: Handle;
    pid: int32;
    exit: Endpoint;
    input: Endpoint | null;
    output: Endpoint | null;
    error: Endpoint | null;
};

export function startChild(plan: owned<Plan>): Launch {
    const lease = channelLease(plan);
    const handle = begin(request(move(plan), lease));
    const { pid, exit, input, output, error } = ports(handle);
    return { handle: move(handle), pid, exit, input, output, error };
}
