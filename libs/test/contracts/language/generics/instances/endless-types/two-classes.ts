import { Arc } from "common:arc";
export class A<T> { b: Arc<B<T>> | null; constructor() { this.b = null; } } export class B<T> { a: Arc<A<T[]>> | null; constructor() { this.a = null; } }