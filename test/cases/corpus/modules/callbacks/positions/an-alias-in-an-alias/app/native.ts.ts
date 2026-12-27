type Pair<T> = List<T> | null;
type List<T> = ((a: T, next: owned<() => void>) => void)[];
export declare function get(): Pair<int32>;