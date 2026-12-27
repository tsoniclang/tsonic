// The iterator itself owns scheduling, including a pending return.
export async function* asyncItems(sequence, change) {
    for await (const value of sequence) yield change(value);
}

// A plain sequence whose items are converted, in both directions.
export function itemsOf(sequence, change) {
    return {
        next() {
            const { done, value } = sequence.next();
            return done ? { done, value } : { done, value: change(value) };
        },
        return: value => sequence.return(value),
        [Symbol.iterator]() { return this; },
    };
}
