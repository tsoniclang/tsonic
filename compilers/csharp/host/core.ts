// The names of the language for the shared compiler, and its own failures.
export type { uint32, int32, float64, borrow, mut, owned, origins, Copy as ImplicitlyCopyable };
export { move, is };
export { Error };

// Every `uint32` is one here. On a platform with one type of numbers the question has another answer.
export function isUint32(_value: uint32): boolean {
    return true;
}

export function invalidRange(message: string): never {
    throw new Error(message);
}
