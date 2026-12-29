import { FunctionAst, TypeAst, TypeReference } from "foreign";
class D<V> { constructor() {} m(): uint32 { return g<V>(); } }
function g<T>(): uint32 { const x: T | null = null; return 1; }
function made<T>(): uint32 { return code<() => uint32>({ text: "() => 1", types: [] })(); }
export function a(c: D<int32> | null): uint32 { return 1; }
export function run(): uint32 { return made<int32>(); }