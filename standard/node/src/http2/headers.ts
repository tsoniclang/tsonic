import { Headers, HeaderSnapshot } from "../http/headers";

export function snapshotHeaders(headers: Headers): HeaderSnapshot {
    const names = headers.names();
    let values: string[][] = [];
    for (const name of names) {
        values.add(headers.getValues(name));
    }
    return { names: move(names), values: move(values) };
}
