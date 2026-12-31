import { Header, Pair, Aligned, Envelope, Holder } from "./headers";

function lengthOf(h: Header): uint32 {
    return h.length;
}

export function main(): void {
    let rows: Header[2] = [new Header(1, 2), new Header(3, 4)];
    rows[0].length = 4294967295;
    const odd = lengthOf(rows[0]);
    if (odd !== 4294967295 || rows[0].tag !== 1 || rows[1].tag !== 3 || rows[1].length !== 4) {
        throw new Error("pack one field crossed an element");
    }
    let pairs: Pair[2] = [new Pair(27), new Pair(10)];
    pairs[1].count = 65539;
    if (pairs[1].marker !== 5 || pairs[1].count !== 65539 || pairs[0].count !== 27) {
        throw new Error("pack two field crossed an element");
    }
    let aligned: Aligned[2] = [new Aligned(10), new Aligned(12)];
    aligned[0].value = 305419896;
    if (aligned[0].tag !== 2 || aligned[0].value !== 305419896 || aligned[1].value !== 12) {
        throw new Error("outer alignment moved a packed field");
    }
    let outer = new Envelope(300);
    outer.header.length = 70001;
    if (outer.marker !== 7 || outer.header.tag !== 3 || outer.header.length !== 70001 || outer.tail !== 1025) {
        throw new Error("nested field damaged its neighbors");
    }
    let holder = new Holder(70000);
    holder.item.b = 80000;
    holder.rows[1].a = 8;
    if (holder.mark !== 9 || holder.item.a !== 4 || holder.item.b !== 80000 || holder.tail !== 1025) {
        throw new Error("a record with a gap damaged a packed field");
    }
    if (holder.rows[0].a !== 5 || holder.rows[0].b !== 70001 || holder.rows[1].a !== 8 || holder.rows[1].b !== 70002) {
        throw new Error("an array of records with gaps damaged a packed field");
    }
}
