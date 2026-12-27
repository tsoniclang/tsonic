export class Hold<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
export declare function take<T>(x: owned<Hold<T>>): void;