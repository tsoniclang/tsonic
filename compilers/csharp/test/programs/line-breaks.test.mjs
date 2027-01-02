import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { build, project } from "../support/project.mjs";
import { run } from "../support/generated-program.mjs";

test("long method headers break between parameters while short declarations stay compact", () => {
    const code = run(`function combine(left: int32, right: int32): int32 { return left + right; }
function addContributions(
    northernContribution: int32,
    southernContribution: int32,
    easternContribution: int32,
    westernContribution: int32,
): int32 {
    return combine(northernContribution, southernContribution) + combine(easternContribution, westernContribution);
}
export function main(): void {
    if (addContributions(1, 2, 3, 4) !== 10) throw new Error("wrong contributions");
}`);
    assert.match(code, /internal static int Combine\(int left, int right\)/);
    assert.match(
        code,
        /internal static int AddContributions\(\n {8}int northernContribution, int southernContribution, int easternContribution, int westernContribution\)/,
    );
});

test("a wide call breaks at actual arguments and keeps the nested call intact", () => {
    const code = run(`function next(value: int32): int32 { return value + 1; }
function sum(left: int32, middle: int32, right: int32): int32 { return left + middle + right; }
function total(
    firstContributionIncludingAdjustments: int32,
    secondContributionIncludingAdjustments: int32,
    thirdContributionIncludingAdjustments: int32,
): int32 {
    return sum(firstContributionIncludingAdjustments, next(secondContributionIncludingAdjustments), thirdContributionIncludingAdjustments);
}
export function main(): void {
    if (total(1, 2, 3) !== 7) throw new Error("wrong sum");
}`);
    assert.match(
        code,
        /return Sum\(\n {12}firstContributionIncludingAdjustments,\n {12}Next\(secondContributionIncludingAdjustments\),\n {12}thirdContributionIncludingAdjustments\);/,
    );
});

test("wide logical chains, conditional arms and union payloads break at expression boundaries", () => {
    const code = run(`type Amount = int32 | null;
function choose(
    firstContributionIncludingAdjustments: int32,
    secondContributionIncludingAdjustments: int32,
    thirdContributionIncludingAdjustments: int32
): Amount {
    if (firstContributionIncludingAdjustments < 0 || secondContributionIncludingAdjustments < 0 || thirdContributionIncludingAdjustments < 0)
        return null;
    return firstContributionIncludingAdjustments > secondContributionIncludingAdjustments
        ? firstContributionIncludingAdjustments
        : thirdContributionIncludingAdjustments;
}
export function main(): void {
    const a = choose(1, 2, 3);
    const b = choose(2, 1, 3);
    if (a === null || a !== 3 || b === null || b !== 2 || choose(1, -1, 2) !== null)
        throw new Error("grouping");
}`);
    const body = code.match(/\bChoose\(\n[^]*?\n    \}/)?.[0];
    assert.ok(body, code);
    assert.match(body, /\|\|\n {12}secondContributionIncludingAdjustments/);
    assert.doesNotMatch(body, /Tag = |Data = new /);
    assert.match(code, /internal static int\? Choose\(/);
    assert.match(body, /\n +\? [^]*?\n +: /);
    assert.deepEqual(
        body.split("\n").filter(line => line.length > 120),
        [],
    );
});
