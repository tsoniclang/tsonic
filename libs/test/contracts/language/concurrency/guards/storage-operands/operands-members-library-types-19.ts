import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
function f(): void { new Arc(1); new Atomic<string>("a"); }
export function main(): void {}