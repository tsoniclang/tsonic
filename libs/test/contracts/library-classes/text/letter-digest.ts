import { createHash } from "node:crypto";
import { fromCode, join, toLowercase, toUppercase } from "common:text";

// Every Unicode 17.0 scalar alone and on each side of a capital sigma.
export function main(): void {
    let hash = createHash("sha256");
    for (let start: uint32 = 0; start < 0x110000; start += 0x400) {
        if (start >= 0xd800 && start < 0xe000) {
            continue;
        }
        let alone: string[] = [];
        let beside: string[] = [];
        for (let code: uint32 = start; code < start + 0x400; code += 1) {
            const letter = fromCode(code);
            if (letter === null) {
                throw new Error("Valid scalar refused");
            }
            alone.push(letter + "\n");
            beside.push("a" + letter + "Σ " + letter + "Σ aΣ" + letter + "\n");
        }
        const text = join(alone, "");
        hash.update(text.toUppercase());
        hash.update(text.toLowercase());
        hash.update(join(beside, "").toLowercase());
    }
    if (hash.digest("hex") !== "51ba2212e37e1a284519178e35b531860a4260d8a75119f11798b03f89a03849") {
        throw new Error("Unicode 17.0 case conversion");
    }
}
