import { unsafe } from "lang:unsafe";
import { Heap, MappedRegion, pointerAt, readVolatile, writeVolatile } from "@tsonic/pointers";
import { addressOf } from "./address";

function outside(region: MappedRegion, offset: uint64): void {
    try {
        region.at<uint8>(offset);
    } catch (error) {
        if (error.message !== "Access outside the mapped region") {
            throw move(error);
        }
        return;
    }
    throw new Error("accepted a byte outside the mapping");
}

function invalidRanges(base: uint64): void {
    let refused: int32 = 0;
    try {
        unsafe(() => pointerAt<uint8>(0));
    } catch (error) {
        if (error.message !== "A mapped address cannot be zero") {
            throw move(error);
        }
        refused += 1;
    }
    // Only construct the range. Never dereference a synthetic address.
    try {
        unsafe(() => new MappedRegion(0xffff_ffff_ffff_fffe, 3));
    } catch (error) {
        if (error.message !== "Mapped range exceeds the address space") {
            throw move(error);
        }
        refused += 1;
    }
    const odd = unsafe(() => new MappedRegion(base + 1, 7));
    try {
        odd.at<uint32>(0);
    } catch (error) {
        if (error.message !== "Misaligned mapped address") {
            throw move(error);
        }
        refused += 1;
    }
    try {
        odd.at<uint32>(4);
    } catch (error) {
        if (error.message !== "Access outside the mapped region") {
            throw move(error);
        }
        refused += 1;
    }
    if (refused !== 4) {
        throw new Error("invalid mapping accepted");
    }
    // Offset three realigns the odd base and fits exactly.
    const lastWord = odd.at<uint32>(3);
    unsafe(() => writeVolatile(lastWord, 305419896));
    if (unsafe(() => readVolatile(lastWord)) !== 305419896) {
        throw new Error("realigned word");
    }
}

export function main(): void {
    const heap = new Heap<uint64>();
    const storage = heap.allocate(1);
    try {
        unsafe(() => storage.write(0));
        const bytes = storage.cast<uint8>();
        const base = unsafe(() => addressOf(bytes));
        const region = unsafe(() => new MappedRegion(base, 8));
        const direct = unsafe(() => pointerAt<uint8>(base));
        const first = region.at<uint8>(0);
        const last = region.at<uint8>(7);
        unsafe(() => writeVolatile(direct, 5));
        unsafe(() => writeVolatile(last, 19));
        const end = unsafe(() => bytes.offset(7));
        if (unsafe(() => readVolatile(first)) !== 5 || unsafe(() => end.read()) !== 19) {
            throw new Error("first or last byte");
        }
        outside(region, 8);
        outside(region, 0xffff_ffff_ffff_ffff);
        invalidRanges(base);
        if (unsafe(() => bytes.read()) !== 5) {
            throw new Error("unexpected overwrite");
        }
    } finally {
        unsafe(() => heap.release(storage, 1));
    }
}
