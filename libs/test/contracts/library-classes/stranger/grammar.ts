// A sequence of plus signs with the flag p denotes its length.
type Problem = { flags: boolean; offset: uint32; reason: string };
type Count = { value: uint32; error: null } | { value: null; error: Problem };

export function literal(pattern: string, flags: string): Count {
    let n: uint32 = 0;
    for (const c of pattern) {
        if (c.code !== 43) {
            return { value: null, error: { flags: false, offset: n, reason: "Expected +" } };
        }
        n += 1;
    }
    if (flags !== "p") {
        return { value: null, error: { flags: true, offset: 0, reason: "Expected p" } };
    }
    return { value: n, error: null };
}
