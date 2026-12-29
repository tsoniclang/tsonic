import { Index } from "common:index";
import { replace } from "lang:storage";
export function main(): void {
    let row: uint32[3] = [4, 5, 6];
    const i = Index.from<3>(2);
    replace(i.ofMut(row), 9);
    if (i.of(row) !== 9) {
        throw new Error("Wrong index");
    }
    try {
        Index.from<3>(3);
    } catch {
        return;
    }
    throw new Error("Extent accepted");
}
