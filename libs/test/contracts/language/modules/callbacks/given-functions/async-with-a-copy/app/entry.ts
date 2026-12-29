import { trim } from "common:text";
import { each } from "g";
export function f(text: string): void { const end = text.trim(); each(move(async () => { const own = end; await work(); if (own === "") return; })); }
async function work(): Task<void> { }