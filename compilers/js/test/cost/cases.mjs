// A choice between constants as a chain of `if` and as a `switch`: node cases.mjs number|tag|text COUNT if|switch
const [kind, count, form] = process.argv.slice(2),
    cases = Array.from({ length: Number(count) }, (_, index) => index);
const constant = index => (kind === "text" ? JSON.stringify("word" + index) : index),
    subject = kind === "tag" ? "value.tag" : "value";
const chain =
    cases.map(index => `if (${subject} === ${constant(index)}) { sum = sum + ${index * 3 + 1} | 0; }`).join(" else ") +
    " else { sum ^= 1; }";
const jump = `switch (${subject}) { ${cases.map(index => `case ${constant(index)}: { sum = sum + ${index * 3 + 1} | 0; break; }`).join(" ")} default: { sum ^= 1; } }`;
const run = new Function(
    "data",
    `let sum = 0; for (let index = 0; index < data.length; index += 1) { const value = data[index]; ${form === "if" ? chain : jump} } return sum;`,
);

// The values are in no order, and equal texts are one object.
const values = cases.map(index => (kind === "text" ? "word" + index : kind === "tag" ? { tag: index } : index)),
    steps = 1 << 16;
let state = 7,
    best = Infinity;
const data = Array.from({ length: steps }, () => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return values[(state >>> 8) % cases.length];
});
for (let round = 0; round < 120; round += 1) {
    const start = performance.now();
    for (let again = 0; again < 10; again += 1) {
        run(data);
    }
    best = Math.min(best, performance.now() - start);
}
console.log(kind, count, form, ((best / 10 / steps) * 1e6).toFixed(2) + " ns");
