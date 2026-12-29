import { Plain } from "lang:capabilities";
import { unsafe } from "lang:unsafe";
import { Heap } from "@tsonic/pointers";
import { byteSize, byteAlignment } from "platform:words";
import { Header, Pair, Aligned, Envelope } from "./headers";

function layout<T extends Plain>(bytes: uint64, alignment: uint64): void {
    if (byteSize<T>() !== bytes || byteAlignment<T>() !== alignment) {
        throw new Error("wrong packed size or alignment");
    }
    const heap = new Heap<T>();
    const start = heap.allocate(2);
    try {
        const second = unsafe(() => start.offset(1));
        const firstByte = start.cast<uint8>();
        const expected = unsafe(() => firstByte.offset(int64(bytes)));
        if (second.cast<uint8>() !== expected) {
            throw new Error("wrong packed array stride");
        }
    } finally {
        unsafe(() => heap.release(start, 2));
    }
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
