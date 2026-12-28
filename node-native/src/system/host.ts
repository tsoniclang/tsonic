export declare function linux(): boolean;
declare class Rows {
    private constructor();
    count(): uint32;
    name(index: uint32): string;
    value(index: uint32): int32;
}
declare function errors(): Rows;
declare function signals(): Rows;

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
