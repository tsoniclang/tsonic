import { NonNull } from "lang:capabilities";

class Cell<T> {}

export type WithoutNull<X> = Cell<X> extends Cell<(infer T extends NonNull) | null> ? T : X;
