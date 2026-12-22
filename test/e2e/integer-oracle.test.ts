import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

interface Domain { readonly name: string; readonly kind: string; readonly width: number; readonly signed: boolean; }
type Operator = "+" | "-" | "*" | "/" | "%";
interface Vector { readonly domain: Domain; readonly token: Operator; readonly left: bigint; readonly right: bigint; }

const domains: Domain[] = [
    { name: "int8", kind: "Int8", width: 8, signed: true },
    { name: "uint8", kind: "UInt8", width: 8, signed: false },
    { name: "int16", kind: "Int16", width: 16, signed: true },
    { name: "uint16", kind: "UInt16", width: 16, signed: false },
    { name: "int32", kind: "Int32", width: 32, signed: true },
    { name: "uint32", kind: "UInt32", width: 32, signed: false },
    { name: "int64", kind: "Int64", width: 64, signed: true },
    { name: "uint64", kind: "UInt64", width: 64, signed: false },
];

function bounds(domain: Domain) {
    const modulus = 1n << BigInt(domain.width);
    const half = modulus >> 1n;
    return domain.signed ? { minimum: -half, maximum: half - 1n } : { minimum: 0n, maximum: modulus - 1n };
}

function selectedVectors(): Vector[] {
    const vectors: Vector[] = [];
    for (const domain of domains) {
        const limits = bounds(domain);
        vectors.push({ domain, token: "+", left: limits.maximum, right: 1n });
        vectors.push({ domain, token: "-", left: limits.minimum, right: 1n });
        if (domain.signed) {
            vectors.push({ domain, token: "*", left: limits.minimum, right: -1n });
            vectors.push({ domain, token: "%", left: -limits.maximum, right: 10n });
            vectors.push({ domain, token: "/", left: limits.minimum, right: -1n });
            vectors.push({ domain, token: "%", left: limits.minimum, right: -1n });
        } else {
            vectors.push({ domain, token: "*", left: limits.maximum, right: limits.maximum });
            vectors.push({ domain, token: "%", left: limits.maximum, right: 10n });
            vectors.push({ domain, token: "/", left: limits.maximum, right: 3n });
        }
    }
    const wide = domains.find(domain => domain.name === "uint64");
    if (wide === undefined) throw new Error("Missing uint64 domain");
    vectors.push({ domain: wide, token: "+", left: 4294967295n, right: 1n });
    vectors.push({ domain: wide, token: "*", left: 4294967295n, right: 4294967297n });
    return vectors;
}

function reference({ domain, token, left, right }: Vector): bigint {
    const value = token === "+" ? left + right : token === "-" ? left - right
        : token === "*" ? left * right : token === "/" ? left / right : left % right;
    return BigInt.asUintN(domain.width, value);
}

function rejectFaults(text: string, count: number, actual: "ZeroDivisor" | "Overflow") {
    const result = check(text + good);
    assert.equal(result.kind(), Rejected);
    assert.throws(() => result.program());
    const diagnostics = result.diagnostics();
    assert.equal(diagnostics.count(), count);
    for (let index = 0; index < diagnostics.count(); index += 1) {
        const issue = diagnostics.at(index);
        assert.equal(issue.code(), "CONST04");
        assert.equal(issue.actual(), actual);
    }
}

test("integer oracle checks wrapping bits and signs across all eight domains", () => {
    const vectors = selectedVectors();
    const text = vectors.map((vector, index) =>
        `const case${index}:${vector.domain.name}=${vector.domain.name}(${vector.left})${vector.token}${vector.domain.name}(${vector.right});`
    ).join("");
    const result = check(text + good);
    assert.equal(result.kind(), Accepted);
    const observed = observe(result.program());
    for (const [index, vector] of vectors.entries()) {
        const expected = reference(vector);
        const selected = observed.use(observed.item(index));
        assert.equal(selected.constant().kind(), vector.domain.kind);
        assert.equal(selected.constant().high(), Number(expected >> 32n));
        assert.equal(selected.constant().low(), Number(expected & 0xffff_ffffn));
    }
});

test("zero divisors fault in every fixed integer domain", () => {
    for (const token of ["/", "%"]) {
        const text = domains.map(({ name, kind }) => `const zero${kind}:${name}=${name}(1)${token}${name}(0);`).join("");
        rejectFaults(text, domains.length, "ZeroDivisor");
    }
});

test("checked overflow faults where wrapping evaluation succeeds", () => {
    const declarations: string[] = [];
    for (const domain of domains) {
        const limits = bounds(domain);
        declarations.push(`const over${domain.kind}:${domain.name}=checked(${domain.name}(${limits.maximum})+${domain.name}(1));`);
        if (domain.signed) {
            declarations.push(`const divide${domain.kind}:${domain.name}=checked(${domain.name}(${limits.minimum})/${domain.name}(-1));`);
        }
    }
    rejectFaults(declarations.join(""), declarations.length, "Overflow");
});

test("checked signed minimum remainder is zero, not division overflow", () => {
    const signed = domains.filter(domain => domain.signed);
    const declarations = signed.map(domain =>
        `const rem${domain.kind}=checked(${domain.name}(${bounds(domain).minimum})%${domain.name}(-1));`);
    const result = check(declarations.join("") + good);
    assert.equal(result.kind(), Accepted);
    const { use, item } = observe(result.program());
    for (const [index, domain] of signed.entries()) {
        const value = use(item(index));
        assert.equal(value.constant().kind(), domain.kind);
        assert.equal(value.constant().high(), 0);
        assert.equal(value.constant().low(), 0);
    }
});
