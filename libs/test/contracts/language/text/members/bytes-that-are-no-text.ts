import { fromBytes } from "common:text";
export function run(first: uint8, second: uint8): string | null { return fromBytes([first, second]); }