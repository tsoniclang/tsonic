import { Add } from "lang:capabilities";
class Fast<T extends Add> {}
type Wrong<X> = X extends Add ? X : Fast<X>;
