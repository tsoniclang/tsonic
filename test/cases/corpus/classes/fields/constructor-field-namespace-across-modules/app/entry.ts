import {A as Label} from "./types";
function readName(a: Label): string { return a.name; }
export function run(n: string): string { return readName(new Label(n)); }