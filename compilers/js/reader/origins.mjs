// A task holds no loan. A returned callable can hold a loan.
const holds = ({ kind, of }) => kind === "function" || (["nullable", "list"].includes(kind) && holds(of));
const isLent = item => !item.text.startsWith("owned<");

// A function of a library. An input that is copied when it is given is owned, and so is a receiver: then the result does not
// depend on the variable of the program. Of the others one is named, a function first, because what a library keeps holds no
// loan. The result has the texts of the inputs and of the result, the input that is its origin, and whether the receiver is
// owned.
export function given(inputs, result) {
    if (!holds(result.convert)) {
        return { texts: inputs.map(item => item.text), text: result.text, origin: null, owned: false };
    }
    const copied = item => item.copy && isLent(item),
        left = inputs.filter(item => !copied(item) && item.kind !== "promise");
    const origin = left.find(item => !isLent(item)) ?? left[0] ?? null;
    return {
        texts: inputs.map(item => (copied(item) ? "owned<" + item.text + ">" : item.text)),
        text: left.length < 2 ? result.text : "origins<" + result.text + ", " + origin.name + ">",
        origin,
        owned: true,
    };
}

// The text of the result of a function of the program. It can come from every input.
export const returned = (inputs, result) =>
    holds(result.convert) && inputs.length > 1
        ? "origins<" + result.text + ", " + inputs.map(item => item.name).join(" | ") + ">"
        : result.text;
