import { f } from "./point";
import { f as again } from "./geometry/../point";
import { type Item } from "data";
import { type Value } from "plugin";
function convert(x: Item): Value { return f(x) === again("ok"); }
export function main(value: string): boolean { return convert(value); }