import { Add } from "lang:capabilities";
import { Add as Other } from "lang:all";
import { Add as Renamed } from "lang:capabilities";
import { Forwarded } from "./other";
function twice<T extends Add & Other & Renamed & Forwarded>(x: T): T {
    return x + x;
}
export function run(): int32 {
    return twice(4);
}
