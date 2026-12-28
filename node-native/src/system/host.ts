import { errors, signals, Rows } from "platform:system/host";
export { linux } from "platform:system/host";

function append(rows: Rows, names: mut<string[]>, values: mut<int32[]>): void {
    for (let i: uint32 = 0; i < rows.count(); i += 1) {
        names.add(rows.name(i));
        values.add(rows.value(i));
    }
}
export function errorRows(names: mut<string[]>, values: mut<int32[]>): void {
    append(errors(), names, values);
}
export function signalRows(names: mut<string[]>, values: mut<int32[]>): void {
    append(signals(), names, values);
}
