import { offset } from "./library.js";
export function first(): uint32 { return offset<4>(); }
export function second(): uint32 { return offset<8>(); }