type Twice<F extends typefn<1>, T> = F<F<T>>;
type Nullable<T> = T | null;
type Answer = Twice<Nullable, string>;
function read(input: Answer): string { return input ?? "empty"; }
export function run(): string { return read(null) + read("!"); }