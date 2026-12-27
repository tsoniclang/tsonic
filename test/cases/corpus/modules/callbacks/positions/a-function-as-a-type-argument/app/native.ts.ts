type List<T> = T[];
type H = (next: owned<() => void>) => void;
export declare function get(): List<H>;