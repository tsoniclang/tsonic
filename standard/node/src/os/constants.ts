import { signalRows, errorRows } from "../system/host";

function table(names: string[], values: int32[]): Map<string, int32> {
    let entries = new Map<string, int32>();
    entries.reserve(names.count);
    for (let i: uint32 = 0; i < names.count; i += 1) {
        entries.set(names[i], values[i]);
    }
    return move(entries);
}

export function signals(): Map<string, int32> {
    let names: string[] = [];
    let values: int32[] = [];
    signalRows(names, values);
    return table(names, values);
}

export function errors(): Map<string, int32> {
    let names: string[] = [];
    let values: int32[] = [];
    errorRows(names, values);
    return table(names, values);
}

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
