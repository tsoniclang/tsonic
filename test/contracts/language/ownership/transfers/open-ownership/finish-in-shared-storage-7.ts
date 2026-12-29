import { Arc, Weak } from "common:arc";
import { Mutex } from "common:mutex";
export function f<T>(a: owned<Arc<T>>, b: owned<Weak<T>>, c: owned<Mutex<T>>): void { }