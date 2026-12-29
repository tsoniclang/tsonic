type Rejection = { flags: boolean; offset: uint32; reason: string };
type Width = { value: uint32; error: null } | { value: null; error: Rejection };

// /+++/p denotes three. A bad character reports its offset in the pattern.
export function literal(pattern: string, flags: string): Width {
    let count: uint32 = 0;
    for (const letter of pattern) {
        if (letter.code !== 43) {
            return { value: null, error: { flags: false, offset: count, reason: "Expected +" } };
        }
        count += 1;
    }
    if (flags === "p") {
        return { value: count, error: null };
    }
    return { value: null, error: { flags: true, offset: 0, reason: "Expected p" } };
}
