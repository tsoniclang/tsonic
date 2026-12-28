// Unicode search keeps the entire input available for assertions. Test needs no indices.
export declare function test(pattern: string, flags: string, text: string): boolean;
// Pairs of UTF-16 offsets, group zero first. Both ends are -1 for an absent capture.
export declare function search(pattern: string, flags: string, text: string, from: uint32): int64[] | null;
