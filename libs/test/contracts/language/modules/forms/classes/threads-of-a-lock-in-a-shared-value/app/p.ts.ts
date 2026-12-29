import { Arc } from "common:arc";
import { Mutex } from "common:mutex";
export class A<T> { private v: Arc<Mutex<T>> | null; constructor() { this.v = null; } }