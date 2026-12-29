import { byteCount } from "common:text";
import { later } from "./turn";
async function wait(): Task<void> { await later(); } export async function f(name: string): Task<int32> { await wait(); return name.byteCount() === 1 ? 1 : 0; }