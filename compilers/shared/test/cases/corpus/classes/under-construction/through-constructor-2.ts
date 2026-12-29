class Self<F extends typefn<1>> { data: F<Self<F>> | null; constructor() { this.data = null; } }
type Id<T> = T;
type No<T> = int32;
export function f(): void { new Self<No>(); }