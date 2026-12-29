import { Mutex } from "common:mutex";
function see(n: int32): int32 { return n; }
function f(m: Mutex<int32 | null>): void { let a = m.lock(); if (a.value !== null) see(a.value); note(); }
function note(): void {}
export function main(): void {}