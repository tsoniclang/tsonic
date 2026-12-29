import {display} from "./library.js";
const numeric=display<int32>(42);
const text=display<string>("name");export function main(): void {}
export function readNumeric():string{return numeric;}
export function readText():string{return text;}