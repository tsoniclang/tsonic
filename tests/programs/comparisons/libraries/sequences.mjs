// A heap path is a leading 1 followed by one bit per directory. Keep every prefix.
function* paths() {
    for (let path = 1; path <= 63; path++) {
        const bits = path.toString(2);
        const prefixes = Array.from(bits, (_, i) => parseInt(bits.slice(0, i + 1), 2));
        yield { args: [path], items: prefixes.reverse() };
    }
}

// Select positions in the full interval instead of stepping either endpoint.
function* ranges() {
    for (let start = -4; start <= 4; start++) {
        for (let end = -4; end <= 4; end++) {
            for (let step = -3; step <= 3; step++) {
                const interval = Array.from(
                    { length: Math.abs(end - start) + 1 },
                    (_, i) => start + i * Math.sign(end - start),
                );
                const items = interval.filter((_, i) => i % (Math.abs(step) || 1) === 0);
                yield { args: [start, end, step], items };
            }
        }
    }
}

export const sequenceDomains = [
    [
        "libraries/walk-up-path:ancestors-walk-up-root-once",
        paths,
        63,
        "45b489ad2043520a42e96c95e2b673b68848c97f5ff81551e6490eef58ab979a",
    ],
    [
        "libraries/brace-expansion:expand-normalizes-stride-and-direction",
        ranges,
        567,
        "32aaf53f1643164fe929615f11d7e90236248a17508cd75c5700991d51bd9b89",
    ],
];

// Closing at any prefix is terminal, even before entry and after natural completion.
export function observe(open, inputs, assert) {
    const done = { done: true, value: undefined };
    for (const { args, items } of inputs) {
        for (let stop = 0; stop <= items.length; stop++) {
            const iterator = open(...args);
            const label = JSON.stringify(args) + " after " + stop + " yields";
            for (const item of items.slice(0, stop)) {
                assert.deepEqual(iterator.next(), { done: false, value: item }, label);
            }
            if (stop === items.length) {
                assert.deepEqual(iterator.next(), done, label);
            }
            assert.deepEqual(iterator.return(), done, label);
            assert.deepEqual(iterator.return(), done, label);
            assert.deepEqual(iterator.next(), done, label);
        }
    }
}
