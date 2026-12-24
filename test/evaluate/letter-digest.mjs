import { createHash } from "node:crypto";

// What every character becomes with the letters of Unicode 17.0, alone and beside a Σ, whose lower case depends on its neighbours.
export const expected = "51ba2212e37e1a284519178e35b531860a4260d8a75119f11798b03f89a03849";

export function letterDigest(upper, lower) {
    const hash = createHash("sha256");
    for (let start = 0; start < 0x110000; start += 0x400) {
        if (start >= 0xd800 && start < 0xe000) continue;
        let alone = "", beside = "";
        for (let code = start; code < start + 0x400; code += 1) {
            const letter = String.fromCodePoint(code);
            alone += letter + "\n";
            beside += "a" + letter + "Σ " + letter + "Σ aΣ" + letter + "\n";
        }
        hash.update(upper(alone)).update(lower(alone)).update(lower(beside));
    }
    return hash.digest("hex");
}
