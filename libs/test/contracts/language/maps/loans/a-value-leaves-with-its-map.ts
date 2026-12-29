import { Map } from "common:collections";
export function run(items: Map<string, int32[]>): borrow<int32[], items> { return items["a"]; }