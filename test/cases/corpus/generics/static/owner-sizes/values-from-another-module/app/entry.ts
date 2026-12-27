import { Kind as Table } from "./kind";
export function small(): uint32 {
    const row: uint8[3] = new Table<2>().buffer();
    return row.slice(0).count;
}
export function large(): uint32 {
    const row: uint8[7] = new Table<6>().buffer();
    return row.slice(0).count;
}