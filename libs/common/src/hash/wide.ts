// LLD-crypto §6. Compress all complete blocks in the range.
import { compress } from "./compress";
import { bigWord } from "./words";

export function largeBlocks(state: mut<uint64[8]>, bytes: Slice<uint8>, constants: Slice<uint64>): void {
    let words = new uint64[16]();
    for (let start: uint32 = 0; start < bytes.len(); start += 128) {
        for (let i: uint32 = 0; i < 16; i += 1) {
            const pos = start + i * 8;
            words[i] = (uint64(bigWord(bytes, pos)) << 32) | uint64(bigWord(bytes, pos + 4));
        }
        compress<uint64>(state, words, constants);
    }
}
