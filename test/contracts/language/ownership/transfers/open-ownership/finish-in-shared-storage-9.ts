import { Arc } from "common:arc";
export function f<T>(t: owned<T>): Arc<T> { return new Arc<T>(move(t)); }