import { Heap, readVolatile, writeVolatile } from "@tsonic/pointers";
import { unsafe } from "lang:unsafe";

function check_int8(): void {
    const heap = new Heap<int8>();
    const start = heap.allocate(3);
    try {
        const middle = unsafe(() => start.offset(1));
        const end = unsafe(() => start.offset(2));
        unsafe(() => start.write(17));
        unsafe(() => middle.write(3));
        unsafe(() => end.write(23));
        const bits: int8 = -127;
        if (unsafe(() => readVolatile(middle)) !== 3) {
            throw new Error("int8 initial read");
        }
        unsafe(() => writeVolatile(middle, bits));
        if (unsafe(() => readVolatile(middle)) !== bits || unsafe(() => middle.read()) !== bits) {
            throw new Error("int8 round trip");
        }
        if (unsafe(() => start.read()) !== 17 || unsafe(() => end.read()) !== 23) {
            throw new Error("int8 crossed a word boundary");
        }
    } finally {
        unsafe(() => heap.release(start, 3));
    }
}

function check_uint8(): void {
    const heap = new Heap<uint8>();
    const start = heap.allocate(3);
    try {
        const middle = unsafe(() => start.offset(1));
        const end = unsafe(() => start.offset(2));
        unsafe(() => start.write(17));
        unsafe(() => middle.write(3));
        unsafe(() => end.write(23));
        const bits: uint8 = 254;
        if (unsafe(() => readVolatile(middle)) !== 3) {
            throw new Error("uint8 initial read");
        }
        unsafe(() => writeVolatile(middle, bits));
        if (unsafe(() => readVolatile(middle)) !== bits || unsafe(() => middle.read()) !== bits) {
            throw new Error("uint8 round trip");
        }
        if (unsafe(() => start.read()) !== 17 || unsafe(() => end.read()) !== 23) {
            throw new Error("uint8 crossed a word boundary");
        }
    } finally {
        unsafe(() => heap.release(start, 3));
    }
}

function check_int16(): void {
    const heap = new Heap<int16>();
    const start = heap.allocate(3);
    try {
        const middle = unsafe(() => start.offset(1));
        const end = unsafe(() => start.offset(2));
        unsafe(() => start.write(17));
        unsafe(() => middle.write(3));
        unsafe(() => end.write(23));
        const bits: int16 = -32767;
        if (unsafe(() => readVolatile(middle)) !== 3) {
            throw new Error("int16 initial read");
        }
        unsafe(() => writeVolatile(middle, bits));
        if (unsafe(() => readVolatile(middle)) !== bits || unsafe(() => middle.read()) !== bits) {
            throw new Error("int16 round trip");
        }
        if (unsafe(() => start.read()) !== 17 || unsafe(() => end.read()) !== 23) {
            throw new Error("int16 crossed a word boundary");
        }
    } finally {
        unsafe(() => heap.release(start, 3));
    }
}

function check_uint16(): void {
    const heap = new Heap<uint16>();
    const start = heap.allocate(3);
    try {
        const middle = unsafe(() => start.offset(1));
        const end = unsafe(() => start.offset(2));
        unsafe(() => start.write(17));
        unsafe(() => middle.write(3));
        unsafe(() => end.write(23));
        const bits: uint16 = 65534;
        if (unsafe(() => readVolatile(middle)) !== 3) {
            throw new Error("uint16 initial read");
        }
        unsafe(() => writeVolatile(middle, bits));
        if (unsafe(() => readVolatile(middle)) !== bits || unsafe(() => middle.read()) !== bits) {
            throw new Error("uint16 round trip");
        }
        if (unsafe(() => start.read()) !== 17 || unsafe(() => end.read()) !== 23) {
            throw new Error("uint16 crossed a word boundary");
        }
    } finally {
        unsafe(() => heap.release(start, 3));
    }
}

function check_int32(): void {
    const heap = new Heap<int32>();
    const start = heap.allocate(3);
    try {
        const middle = unsafe(() => start.offset(1));
        const end = unsafe(() => start.offset(2));
        unsafe(() => start.write(17));
        unsafe(() => middle.write(3));
        unsafe(() => end.write(23));
        const bits: int32 = -2147483647;
        if (unsafe(() => readVolatile(middle)) !== 3) {
            throw new Error("int32 initial read");
        }
        unsafe(() => writeVolatile(middle, bits));
        if (unsafe(() => readVolatile(middle)) !== bits || unsafe(() => middle.read()) !== bits) {
            throw new Error("int32 round trip");
        }
        if (unsafe(() => start.read()) !== 17 || unsafe(() => end.read()) !== 23) {
            throw new Error("int32 crossed a word boundary");
        }
    } finally {
        unsafe(() => heap.release(start, 3));
    }
}

function check_uint32(): void {
    const heap = new Heap<uint32>();
    const start = heap.allocate(3);
    try {
        const middle = unsafe(() => start.offset(1));
        const end = unsafe(() => start.offset(2));
        unsafe(() => start.write(17));
        unsafe(() => middle.write(3));
        unsafe(() => end.write(23));
        const bits: uint32 = 4294967294;
        if (unsafe(() => readVolatile(middle)) !== 3) {
            throw new Error("uint32 initial read");
        }
        unsafe(() => writeVolatile(middle, bits));
        if (unsafe(() => readVolatile(middle)) !== bits || unsafe(() => middle.read()) !== bits) {
            throw new Error("uint32 round trip");
        }
        if (unsafe(() => start.read()) !== 17 || unsafe(() => end.read()) !== 23) {
            throw new Error("uint32 crossed a word boundary");
        }
    } finally {
        unsafe(() => heap.release(start, 3));
    }
}

function check_int64(): void {
    const heap = new Heap<int64>();
    const start = heap.allocate(3);
    try {
        const middle = unsafe(() => start.offset(1));
        const end = unsafe(() => start.offset(2));
        unsafe(() => start.write(17));
        unsafe(() => middle.write(3));
        unsafe(() => end.write(23));
        const bits: int64 = -9223372036854775807;
        if (unsafe(() => readVolatile(middle)) !== 3) {
            throw new Error("int64 initial read");
        }
        unsafe(() => writeVolatile(middle, bits));
        if (unsafe(() => readVolatile(middle)) !== bits || unsafe(() => middle.read()) !== bits) {
            throw new Error("int64 round trip");
        }
        if (unsafe(() => start.read()) !== 17 || unsafe(() => end.read()) !== 23) {
            throw new Error("int64 crossed a word boundary");
        }
    } finally {
        unsafe(() => heap.release(start, 3));
    }
}

function check_uint64(): void {
    const heap = new Heap<uint64>();
    const start = heap.allocate(3);
    try {
        const middle = unsafe(() => start.offset(1));
        const end = unsafe(() => start.offset(2));
        unsafe(() => start.write(17));
        unsafe(() => middle.write(3));
        unsafe(() => end.write(23));
        const bits: uint64 = 18446744073709551614;
        if (unsafe(() => readVolatile(middle)) !== 3) {
            throw new Error("uint64 initial read");
        }
        unsafe(() => writeVolatile(middle, bits));
        if (unsafe(() => readVolatile(middle)) !== bits || unsafe(() => middle.read()) !== bits) {
            throw new Error("uint64 round trip");
        }
        if (unsafe(() => start.read()) !== 17 || unsafe(() => end.read()) !== 23) {
            throw new Error("uint64 crossed a word boundary");
        }
    } finally {
        unsafe(() => heap.release(start, 3));
    }
}

export function main(): void {
    check_int8();
    check_uint8();
    check_int16();
    check_uint16();
    check_int32();
    check_uint32();
    check_int64();
    check_uint64();
}
