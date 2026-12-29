import { unsafe } from "lang:unsafe";
import { pointer } from "@tsonic/pointers";

export function main(): void {
    let values: int32[] = [4, 5];
    const first = unsafe(() => pointer(values.slice(0)));
    const next = first.offset(1);
    const x = first.read();
    first.write(3);
    if (values[0] !== 3) throw new Error("write");
}
