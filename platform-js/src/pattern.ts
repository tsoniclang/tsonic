// Dynamic construction owns its engines. A call retains no input or cursor.
export declare class Engine {
    constructor(pattern: string, flags: string);
    test(text: string): boolean;
    search(text: string, from: uint32): int64[] | null;
}

// The literal table holds 256 entries keyed by spelling and flags.
// At capacity a new key evicts the oldest insertion. Hits leave order alone.
// Test omits indices. Search returns UTF-16 pairs including group zero.
// Both ends of an absent capture are -1.
export declare function test(pattern: string, flags: string, text: string): boolean;
export declare function search(pattern: string, flags: string, text: string, from: uint32): int64[] | null;
