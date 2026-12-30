import { NonNull } from "lang:capabilities";
type Amb<X> = X extends (infer T extends NonNull) | null ? T : X;
