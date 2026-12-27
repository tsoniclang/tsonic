export class Hold<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
export declare function get(): Hold<(next: owned<() => void>) => void>;