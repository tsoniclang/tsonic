import { Index } from "common:index";

// Refuse the indicated use. The witness has a different extent.
export function main(): void {
    const pair: uint32[2] = [1, 2];
    Index.from<3>(0).of(pair);
}
