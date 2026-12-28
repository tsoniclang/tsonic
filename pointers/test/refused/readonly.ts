import { unsafe } from "lang:unsafe";
import { pointer } from "@tsonic/pointers";

export function main(): void {
    const items: uint8[] = [10, 11];
    const first = unsafe(() => pointer(items.slice(0)));
}
