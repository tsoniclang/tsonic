import { Map } from "common:collections";
export function run(a: owned<Map<string, int32>>): Map<string, int32> { return move(a); }