type H<T> = (next: T) => void;
export declare function get(): (n: int32) => H<() => void>;