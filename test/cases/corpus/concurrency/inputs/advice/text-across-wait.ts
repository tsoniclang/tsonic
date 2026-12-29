import { later } from "./turn";
async function read(name: string): Task<boolean> { await later(); return name === "x"; }
export async function run(): Task<boolean> { return await read("x"); }
