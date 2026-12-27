import { Ring } from "./ring";
function read<M extends comptime<uint32>>(): uint32 {
    const ring = new Ring<M>();
    const other = ring.copyRow();
    return ring.row.slice(0).count * 10 + other.slice(0).count;
}
export function positive(): uint32 { return read<4>(); }
export function empty(): uint32 { return read<0>(); }