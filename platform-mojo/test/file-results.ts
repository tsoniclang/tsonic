import { directoryResult, linkText } from "platform:file-results";

function rejected(bytes: uint8[]): void {
    try {
        directoryResult(bytes);
    } catch (e) { return; }
    throw new Error("Accepted an invalid directory result");
}

export function main(): void {
    const bytes: uint8[] = [1,0,0,0,0,0,0,0,8,97, 2,0,0,0,0,0,0,0,4,195,169];
    let page = directoryResult(bytes);
    const names = page.takeNames();
    const kinds = page.takeKinds();
    if (names.count !== 2 || names[0] !== "a" || names[1] !== "é") throw new Error("order");
    if (kinds.count !== 2 || kinds[0] !== 8 || kinds[1] !== 4) throw new Error("kinds");
    let empty = directoryResult([]);
    if (empty.takeNames().count !== 0 || empty.takeKinds().count !== 0) throw new Error("empty page");
    if (linkText([46,46,47,97]) !== "../a") throw new Error("relative link");
    rejected([1,0,0,0,0,0,0,0]);
    rejected([2,0,0,0,0,0,0,0,8,97]);
    rejected([1,0,0,0,1,0,0,0,8,97]);
    rejected([1,0,0,0,0,0,0,0,5,97]);
    rejected([1,0,0,0,0,0,0,0,8,255]);
    rejected([1,0,0,0,0,0,0,0,8,47]);
    rejected([1,0,0,0,0,0,0,0,8,0]);
}
