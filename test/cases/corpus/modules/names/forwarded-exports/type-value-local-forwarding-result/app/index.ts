import { Flag, type Flag as JustType } from "./point.js";
function checked(value: JustType): Flag { return value; }
export function run(value: boolean): boolean { return Flag() && checked(value); }