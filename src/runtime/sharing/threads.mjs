// A selected program has no scoped launches. Body cleanup finishes before the call returns or throws.
export function scope(body) {
    body(Object.create(null));
}

// No program can register a waiter on this target. Both notifications act on an empty set.
class Condition {
    signal() {}
    signalAll() {}
}

// Only a wait could observe the association. Keep neither the mutex nor its payload alive.
export function condition(mutex) {
    return new Condition();
}
