import { f } from "./point.js";
import { f as again } from "./geometry/../point.js";
import { Item } from "data";
import { type Value } from "plugin";
function convert(x: Item): Value { return true; }
export function main(): void { f(); again(); }