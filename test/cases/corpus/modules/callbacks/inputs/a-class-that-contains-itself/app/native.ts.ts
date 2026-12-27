export class Link<T> { next: Shared<Link<T>> | null; value: T; constructor(value: owned<T>) { this.next = null; this.value = move(value); } }
export declare function take<T>(x: owned<Link<T>>): void;