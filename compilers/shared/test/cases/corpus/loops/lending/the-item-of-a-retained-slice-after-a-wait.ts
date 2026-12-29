import { later } from "./turn";
class Name { text: string; constructor(text: string) { this.text = text; } }
async function pause(): Task<void> { await later(); }
async function find(names: owned<Name[]>): Task<uint32> { let count: uint32 = 0; for (const name of names.slice(1)) { await pause(); if (name.text === "a") count = 1; } return count; }
export async function run(): Task<uint32> { return await find([new Name("b"), new Name("a")]); }