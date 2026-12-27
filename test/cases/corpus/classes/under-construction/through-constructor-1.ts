class Self<F extends typefn<1>> { data: F<Self<F>> | null; constructor() { this.data = null; } }
type Id<T> = T;
export function f(a: Self<Id>): void {}