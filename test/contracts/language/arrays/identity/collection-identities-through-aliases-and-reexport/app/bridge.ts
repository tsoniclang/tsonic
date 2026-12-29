import { Index } from "common:index";
export type {Index as Slot};
export function first(): Index<2> | null {
    return Index.from<2>(1);
}