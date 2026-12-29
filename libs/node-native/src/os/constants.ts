import { Map } from "common:collections";
export { systemErrors as errors, systemSignals as signals } from "common:process/tables";

export function priorities(): Map<string, int32> {
    let priority = new Map<string, int32>();
    priority.reserve(6);
    priority.set("PRIORITY_LOW", 19);
    priority.set("PRIORITY_BELOW_NORMAL", 10);
    priority.set("PRIORITY_NORMAL", 0);
    priority.set("PRIORITY_ABOVE_NORMAL", -7);
    priority.set("PRIORITY_HIGH", -14);
    priority.set("PRIORITY_HIGHEST", -20);
    return move(priority);
}
