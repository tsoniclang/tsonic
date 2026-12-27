class Self<F extends typefn<1>> { data: F<Self<F>> | null; constructor() { this.data = null; } }
type Id<T> = T;
function g<F extends typefn<1>>(): void { new Self<F>(); }
export function f(): void { g<Id>(); }