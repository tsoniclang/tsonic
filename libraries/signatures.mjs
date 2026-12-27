import ts from "typescript";
import { nullable } from "./forms.mjs";
import { fewest, placesOf, unfit } from "./inputs.mjs";
import { withoutNames } from "./origins.mjs";
import { mentions, never } from "./types.mjs";

// The most inputs that are described for a `...rest` that is no input of its own, and the most forms of one number of inputs.
const most = 8, limit = 64;

function* choices(lists) {
    if (lists.length === 0) { yield []; return; }
    for (const rest of choices(lists.slice(0, -1))) for (const item of lists.at(-1)) yield [...rest, item];
}

// The input in place `index`. The last one repeats if it is `...rest`.
const place = (row, index) => index < row.length ? row[index] : row.at(-1)?.rest ? row.at(-1) : undefined;
const takes = (row, count) => (count <= row.length || row.at(-1)?.rest) && row.slice(count).every(item => item.optional || item.rest);
const repeats = ({ places }) => places.at(-1)?.rest === true;

// What is passed for `null`, as a type, or nothing if the input cannot be `null`.
const absence = (checker, item) => item.absent === undefined ? [] : [item.absent === "undefined" ? checker.getUndefinedType() : checker.getNullType()];
const typesOf = (checker, item) => [...item.types, ...absence(checker, item)];

// Whether some type of the program could have a field of the target with another type, because its own type lacks it.
function lacks(checker, type, target, depth = 0) {
    const object = item => (item.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection)) !== 0;
    if (type === target || depth > 3 || !object(type) || type.getCallSignatures().length > 0) return false;
    const fit = (target.isUnion() ? target.types : [target]).filter(part => checker.isTypeAssignableTo(type, part));
    return fit.length > 0 && fit.every(part => object(part) && checker.getPropertiesOfType(part).some(item => {
        const own = checker.getPropertyOfType(type, item.name);
        return own === undefined ? (item.flags & ts.SymbolFlags.Optional) !== 0
            : lacks(checker, checker.getTypeOfSymbol(own), checker.getTypeOfSymbol(item), depth + 1);
    }));
}

// The fixed values in the target that belong to a type with any text or any number. Null if they cannot be listed.
function fixed(checker, item, target) {
    if (item.values !== null || (item.kind !== "text" && item.kind !== "number")) return [];
    const inside = (target.isUnion() ? target.types : [target]).filter(part => item.types.some(type => checker.isTypeAssignableTo(part, type)));
    if (inside.some(part => part.flags & (ts.TypeFlags.TemplateLiteral | ts.TypeFlags.StringMapping))) return null;
    return inside.filter(part => part.isStringLiteral() || part.isNumberLiteral()).map(part => part.value);
}

// Whether TypeScript would take this signature for the inputs: "yes", "no", "some" of their values, or a list with the
// fixed values for each input. `parameters` are the type parameters that this signature can use.
function accepts(checker, row, choice, parameters) {
    const listed = choice.map(() => []);
    // Without the number of its places it can need more inputs.
    let sure = !row.at(-1)?.open;
    for (const [index, item] of choice.entries()) {
        const { type: target, open } = place(row, index);
        // What an open type parameter stands for decides the caller.
        const types = typesOf(checker, item);
        // The type parameter of one input alone becomes the type of the argument.
        const bound = target.flags & ts.TypeFlags.TypeParameter && choice.every((_, at) => at === index || !mentions(checker, place(row, at).type, target)) ? checker.getBaseConstraintOfType(target) : undefined;
        if (!open && bound !== undefined && parameters.includes(target) && !mentions(checker, bound, null) && types.every(type => !mentions(checker, type, null) && checker.isTypeAssignableTo(type, bound) && !lacks(checker, type, bound))) continue;
        if (open || mentions(checker, target, null)) {
            if (!open && types.every(type => never(checker, type, target, parameters))) return "no";
            sure = false;
            continue;
        }
        const fits = types.filter(type => checker.isTypeAssignableTo(type, target));
        if (fits.length === types.length) {
            if (fits.some(type => lacks(checker, type, target))) sure = false;
            continue;
        }
        if (fits.length === 0 && !types.some(type => mentions(checker, type, null))) {
            const values = fixed(checker, item, target);
            if (values?.length === 0) return "no";
            if (values !== null) { listed[index] = values; continue; }
        }
        sure = false;
    }
    if (!sure) return "some";
    return listed.every(values => values.length === 0) ? "yes" : listed;
}

// The signatures in the order in which TypeScript tries them, each with its written number. This is `reorderCandidates` of
// TypeScript 6: those with a literal come first, and a later declaration of an interface comes before the earlier ones.
function ordered(checker, signatures) {
    const result = [], hasLiteral = 2;
    let parent, symbol, first = 0, index = 0, special = 0;
    for (const [order, signature] of signatures.entries()) {
        const own = signature.declaration?.symbol && checker.getMergedSymbol(signature.declaration.symbol), around = signature.declaration?.parent;
        if (symbol !== undefined && own !== symbol) index = first = result.length;
        else index = parent !== undefined && around === parent ? index + 1 : first;
        [parent, symbol] = [around, own];
        const literal = (signature.flags & hasLiteral) !== 0;
        result.splice(literal ? special : index, 0, { signature, order });
        if (literal) { special += 1; first += 1; }
    }
    return result;
}

// What an input can be, for a signature that is left out.
const onlyNull = { kinds: ["null"], native: "null" };
// Who owns the value does not matter for a call that is refused, and a type of its own cannot say it.
const known = item => item.types.length === 0 ? onlyNull : { text: item.held ?? item.text, kind: item.kind, values: item.values };
// An input that can be `null` and has no form keeps `null` as a choice, because an earlier signature can receive it.
const withNull = row => row.empty === null || row.forms.length > 0 ? row : { ...row, forms: [{ types: [], values: null, absent: absentOf(row) }] };
const absentOf = row => row.empty === "undefined" ? "undefined" : "null";

// The parts of a union without a form. A value that has a form in this signature is passed in it, so it means none of them.
// `last` says that no later signature takes this number of inputs.
const whole = { text: "text", number: "number", truth: "truth", bytes: "list", list: "list" };
function apart({ forms, others }, last) {
    const taken = new Set(forms.filter(form => form.values === null).map(form => whole[form.kind]).filter(kind => kind !== "list" || last));
    return others.map(other => other.kinds === undefined ? other : { ...other, kinds: other.kinds.filter(kind => !taken.has(kind)) });
}

// The inputs of a second candidate that the first one with the same types does not receive, or null if it receives all or
// refuses the others itself.
function beyond(first, inputs) {
    const own = (item, index) => item.values === null || first[index].values === null ? [] : item.values.filter(value => !first[index].values.includes(value));
    const at = inputs.findIndex((item, index) => own(item, index).length > 0);
    return at === -1 ? null : inputs.map((item, index) => [index === at ? { ...known(item), values: own(item, index) } : known(item)]);
}

// The calls that a program can make of a function with these signatures, and what is left out with its reason. The output
// calls it with an object of the type `receiver`, or without one if that is null.
export function calls(forms, signatures, at, receiver) {
    const { checker } = forms, made = new Map(), omitted = new Map();
    const rows = ordered(checker, signatures).flatMap(row => placesOf(checker, row.signature).map(places => ({ ...row, places })));
    const longest = Math.max(0, ...rows.filter(row => !repeats(row)).map(row => row.places.length));
    const several = rows.filter(repeats).length > 1;
    const state = { checker, forms, at, receiver, rows, longest, several, made, omitted };
    for (const number of rows.keys()) describeSignature(state, number);
    return { calls: [...made.values()].filter(item => item.inputs !== null), omitted: [...omitted.values()] };
}

const parametersOf = (at, { signature }) => [...at.generics.rows.keys(), ...signature.typeParameters ?? []];
const inner = (at, name) => ({ ...at, name: at.name + "_" + name });

function leaveCall(omitted, reason, list) {
    omitted.set(JSON.stringify([reason, list]), { inputs: list, reason });
}

function describeSignature(state, number) {
    const { checker, forms, at, receiver, longest, several, omitted } = state;
    const { signature, places: row } = state.rows[number];
    const needed = fewest(row), rest = repeats({ places: row }), single = row.length - (rest ? 1 : 0);
    const object = unfit(checker, signature, receiver);
    if (row.at(-1)?.open) { leaveCall(omitted, "the number of inputs in " + row.at(-1).name + " is not known", null); return; }
    const every = at.generics.ofSignature(checker, signature, row.flatMap(item => [item.type, item.whole ?? item.type]));
    const more = rest ? forms.remaining(every.settle(checker, row.at(-1).type, false), every.settle(checker, row.at(-1).list, false), { ...inner(at, row.at(-1).name), generics: every }) : null;
    // One declaration takes any number of them. The other numbers are only compared with the other signatures, and the
    // last one stands for all that are longer than every signature with a fixed number.
    const last = more !== null ? Math.max(single, longest) + 1 : rest ? Math.max(most, row.length) : row.length;
    // A call without any of them can fit two such declarations, and it does not say what a type parameter is.
    const empty = several || (signature.typeParameters ?? []).some(item => rest && mentions(checker, row.at(-1).type, item));
    const scope = { state, number, needed, single, object, more, last, empty };
    for (let count = needed; count <= last; count += 1) describeCount(scope, count);
}

function describeCount(scope, count) {
    const { state, number, needed, single, object, more, last, empty } = scope;
    const { checker, forms, at, rows, omitted } = state;
    const { signature, places: row } = rows[number];
    const used = Array.from({ length: count }, (_, index) => place(row, index));
    const final = !rows.slice(number + 1).some(other => takes(other.places, count));
    const generics = at.generics.ofSignature(checker, signature, used.flatMap(item => [item.type, item.whole ?? item.type]));
    const covered = more !== null && count < last && count >= single + (empty ? 1 : 0);
    const given = used.map((item, index) => {
        if (more !== null && index >= single) return { forms: [more.one], others: [], empty: null };
        const made = forms.give(generics.settle(checker, item.type, false), { ...inner(at, item.name), generics }), row = { ...made, others: apart(made, final) };
        return index < needed ? withNull(required(row)) : row.empty === "undefined" && row.others.length > 0 ? row : withNull(row);
    });
    const result = forms.take(generics.settle(checker, signature.getReturnType(), true), { ...inner(at, "result"), generics });
    const open = generics.open.map(item => item.name);
    const names = (name, texts) => texts.some(text => new RegExp("(?<![\\w$])" + name.replaceAll("$", "\\$") + "(?![\\w$])").test(text ?? ""));
    for (const [index, item] of given.entries()) {
        if (given.every((other, at) => at === index || other.others.length === 0)) item.others = item.others.map(other => laterInput(scope, other, index, given));
    }
    const all = given.map(item => [...item.forms.map(known), ...item.others]);
    if (object !== null) { leaveCall(omitted, "it needs an object of the type " + object, all); return; }
    for (const [index, item] of given.entries()) {
        if (item.others.length > 0) leaveCall(omitted, "the input " + used[index].name + " can be " + item.others.map(other => other.native).join(" or "), all.map((list, at) => at === index ? item.others : list));
    }
    if (given.some(item => item.forms.length === 0)) return;
    if (given.reduce((size, item) => size * item.forms.length, 1) > limit) { leaveCall(omitted, "too many forms", all); return; }
    // A part of a union that is not chosen can be the only one with a type parameter.
    for (const choice of choices(given.map(item => item.forms))) addCandidate(scope, choice, covered, result, open.filter(name => names(name, [...choice.map(item => item.text), result.text])));
}

// What is known of a part without a form, without the kinds that an earlier signature always takes.
function laterInput(scope, other, index, given) {
    const { checker, forms, at } = scope.state;
    const { anyText: text, number, truth } = forms.probes, types = { text, number, truth };
    const taken = kind => Object.hasOwn(types, kind) && [...choices(given.map((item, at) => at === index ? [{ kind, types: [types[kind]], values: null }] : item.forms))]
        .every(choice => before(scope, choice).some(other => accepts(checker, other.places, choice, parametersOf(at, other)) === "yes"));
    return other.kinds === undefined ? other : { ...other, kinds: other.kinds.filter(kind => !taken(kind)) };
}

function before(scope, choice) {
    return scope.state.rows.slice(0, scope.number).filter(other => takes(other.places, choice.length));
}

function addCandidate(scope, choice, covered, result, open) {
    const { state, number, more, last, single } = scope;
    const { checker, at, made, omitted } = state;
    const { signature, order, places: row } = state.rows[number];
    const reserved = [];
    let left = choice, unsure = false;
    for (const other of before(scope, choice)) {
        const earlier = other.places;
        left = left.map((item, index) => narrowInput(checker, item, index, left, earlier));
        if (left.some(item => typesOf(checker, item).length === 0)) return;
        const answer = accepts(checker, earlier, left, parametersOf(at, other));
        if (answer === "yes") return;
        if (other.order === order) continue;
        unsure ||= answer === "some";
        if (Array.isArray(answer) && !checker.isTypeAssignableTo(other.signature.getReturnType(), signature.getReturnType())) reserved.push(answer);
    }
    const bare = left.findIndex(item => item.types.length === 0);
    if (bare !== -1) { leaveCall(omitted, "the input " + place(row, bare).name + " can be null", left.map(item => [known(item)])); return; }
    const longer = more !== null && left.length === last, key = (longer ? "..." : "") + left.map(item => withoutNames(item.text)).join(", "), first = made.get(key), others = first === undefined ? left.map(item => [known(item)]) : beyond(first.given, left);
    if (others === null) return;
    if (result.text === null) { leaveCall(omitted, "the result is " + result.reason, others); return; }
    if (first !== undefined) { leaveCall(omitted, "another signature has the same inputs in Tsonic", others); return; }
    if (unsure) { leaveCall(omitted, "an earlier signature can take the same inputs", others); return; }
    for (const values of reserved) {
        const list = left.map((item, index) => [values[index].length === 0 ? known(item) : { ...known(item), values: values[index] }]), wanted = JSON.stringify(list);
        if (![...omitted.values()].some(item => JSON.stringify(item.inputs) === wanted)) leaveCall(omitted, "an earlier signature takes these values", list);
    }
    if (covered) { made.set(key, { given: left, inputs: null }); return; }
    const names = new Set(), inputs = longer ? [...left.slice(0, single), more.all] : left;
    const named = index => {
        const wanted = place(row, index).name + (index < single || longer ? "" : index);
        let name = wanted;
        for (let next = 2; names.has(name); next += 1) name = wanted + "_" + next;
        names.add(name);
        return name;
    };
    made.set(key, { signature: order, open, result, given: left, inputs: inputs.map((item, index) => ({ name: named(index), ...item })) });
}

// Takes away `null` and the values of a fixed list that an earlier signature receives, if all other inputs fit there too.
function narrowInput(checker, item, index, all, earlier) {
    if (item.values === null && item.absent === undefined) return item;
    const target = at => place(earlier, at).type, fits = (type, at) => !place(earlier, at).open && !mentions(checker, target(at), null) && checker.isTypeAssignableTo(type, target(at));
    if (!all.every((other, at) => at === index || typesOf(checker, other).every(type => fits(type, at)))) return item;
    const left = absence(checker, item).some(type => fits(type, index)) ? { ...item.whole, types: item.types, values: item.values } : item;
    if (item.values === null) return left;
    const kept = item.types.map((type, at) => [type, item.values[at]]).filter(([type]) => !fits(type, index));
    return { ...left, types: kept.map(pair => pair[0]), values: kept.map(pair => pair[1]) };
}

// What is known of an input that can be null and has no form to which this could be added.
export function missing(given) {
    return given.empty === null || given.forms.length > 0 ? given : { ...given, others: [...given.others, onlyNull] };
}

// An input that must be given can be empty if its type says so. If it can be left out, the call without it says that.
export function required(given) {
    if (given.empty === null || given.forms.length === 0) return given;
    if (given.forms[0].kind === "unknown") return given;
    // A slice is a loan, and a loan is never `null`.
    const at = given.forms.findIndex(form => !form.text.startsWith("Slice<")), absent = absentOf(given);
    if (at === -1) return { ...given, others: [...given.others, onlyNull] };
    const first = given.forms[at];
    return { ...given, forms: given.forms.with(at, { ...nullable(first, absent), values: first.values, absent, whole: first }) };
}
