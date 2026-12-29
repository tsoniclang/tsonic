import { Plain } from "lang:capabilities";
import { unsafe } from "lang:unsafe";
import { Heap, MappedRegion } from "@tsonic/pointers";
import { addressOf } from "./address";
import { Header, Pair, Aligned, Envelope } from "./headers";

function layout<T extends Plain>(bytes: uint64, alignment: uint64): void {
    const heap = new Heap<T>();
    const start = heap.allocate(2);
    try {
        const second = unsafe(() => start.offset(1));
        const firstByte = start.cast<uint8>();
        const expected = unsafe(() => firstByte.offset(int64(bytes)));
        if (second.cast<uint8>() !== expected) {
            throw new Error("wrong packed array stride");
        }
        const base = unsafe(() => addressOf(firstByte));
        const region = unsafe(() => new MappedRegion(base, bytes + alignment));
        // The first positive aligned offset fits exactly.
        const aligned = unsafe(() => firstByte.offset(int64(alignment)));
        if (region.at<T>(alignment).cast<uint8>() !== aligned) {
            throw new Error("wrong aligned offset");
        }
        for (let offset: uint64 = 1; offset < alignment; offset += 1) {
            refused<T>(region, offset, "Misaligned mapped address");
        }
        refused<T>(region, alignment + 1, "Access outside the mapped region");
    } finally {
        unsafe(() => heap.release(start, 2));
    }
}

function refused<T extends Plain>(region: MappedRegion, offset: uint64, reason: string): void {
    try {
        region.at<T>(offset);
    } catch (error) {
        if (error.message !== reason) {
            throw move(error);
        }
        return;
    }
    throw new Error("invalid packed access accepted");
}

export function main(): void {
    layout<Header>(5, 1);
    layout<Pair>(6, 2);
    layout<Aligned>(8, 4);
    layout<Envelope>(8, 1);

    const heap = new Heap<Aligned>();
    const start = heap.allocate(2);
    try {
        const second = unsafe(() => start.offset(1));
        unsafe(() => start.write(new Aligned(0)));
        unsafe(() => second.write(new Aligned(17)));
        // The four equal bytes test offset one on either byte order.
        const bytes = start.cast<uint8>();
        for (let i: int64 = 1; i <= 4; i += 1) {
            const byte = unsafe(() => bytes.offset(i));
            unsafe(() => byte.write(1));
        }
        const first = unsafe(() => start.read());
        const next = unsafe(() => second.read());
        if (first.tag !== 2 || first.value !== 16843009 || next.value !== 17) {
            throw new Error("bad field offset or stride");
        }
    } finally {
        unsafe(() => heap.release(start, 2));
    }
}
