import { Arc, Weak } from "common:arc";
import { FunctionAst, TypeAst, TypeReference } from "common:ast";
import { Atomic } from "common:atomic";
import { Set } from "common:collections";
import { Unknown } from "common:interop";
import { Mutex } from "common:mutex";
import { Match, RegExp } from "common:pattern";
import { Position } from "common:text";
@reference class Shape { n: int32; constructor() { this.n = 1; } }
interface Named { name(): string; }
function count(type: TypeAst): uint32 { return 1; }
const a = comptime(count(ast<Task<int32>>()));
const b = comptime(count(ast<Sequence<int32>>()));
const c = comptime(count(ast<AsyncSequence<int32>>()));
const d = comptime(count(ast<Arc<int32>>()));
const e = comptime(count(ast<Weak<int32>>()));
const f = comptime(count(ast<Mutex<int32>>()));
const g = comptime(count(ast<Atomic<int32>>()));
const h = comptime(count(ast<Unknown>()));
const i = comptime(count(ast<Set<string>>()));
const j = comptime(count(ast<Error>()));
const k = comptime(count(ast<RegExp>()));
const l = comptime(count(ast<Match>()));
const m = comptime(count(ast<Position>()));
const n = comptime(count(ast<Shape>()));
const o = comptime(count(ast<Named>()));
const p = comptime(count(ast<() => int32>()));
export function run(): uint32 { return a; }