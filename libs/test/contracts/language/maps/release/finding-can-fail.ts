import { Map } from "common:collections";
export function run(items: Map<string, int32>): int32 { try { return items["a"]; } catch (e) {} }