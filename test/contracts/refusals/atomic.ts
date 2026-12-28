import { Atomic } from "lang:threads";
import { int128 } from "lang:numbers";

export function main(): void {
    const counter = new Atomic<int128>(0);
}
