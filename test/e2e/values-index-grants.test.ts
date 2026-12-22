import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good } from "../fixtures/consumer.ts";

const library = 'import {FixedArray,Fin} from "tsonic/collections";';
const pair = "function pair(first:mut<int32>,second:mut<int32>):void{}";
const view = "function view(first:int32,second:int32):void{}";
const cellsPair = "function cellsPair(first:mut<uint32>,second:mut<uint32>):void{}";
const whole = "function whole(all:mut<FixedArray<int32,65536>>,one:mut<int32>):void{}";
const reverse = "function reverse(one:mut<int32>,all:mut<FixedArray<int32,65536>>):void{}";
const mutableArray = "values:mut<FixedArray<int32,65536>>";

function accept(input: string): void {
    const result = check(input);
    assert.equal(result.kind(), Accepted, input);
    result.program();
}

function refuse(input: string) {
    const result = check(input);
    assert.equal(result.kind(), Rejected, input);
    const issue = result.diagnostics().at(0);
    assert.equal(issue.code(), "ACCESS03", input);
    assert.throws(() => result.program());
    return issue;
}

test("disjoint constants on 2 and 65000 are accepted in both argument orders", () => {
    const input = library + pair + "function run(" + mutableArray + "):void{" +
        "pair(values[2],values[65000]);pair(values[65000],values[2]);}" + good;
    accept(input);
});

test("folded distinct constants and shared dynamic reads are accepted", () => {
    const folded = library + pair + "function run(" + mutableArray + "):void{pair(values[1+1],values[3]);}" + good;
    accept(folded);
    const shared = library + view + "function run(values:FixedArray<int32,65536>,index:uint32,slot:Fin<65536>):void{" +
        "view(values[index],values[index]);view(values[slot],values[slot]);view(values[index],values[slot]);" +
        "view(values[2],values[index]);}" + good;
    accept(shared);
});

test("aliasing constants, dynamic indices and Fin values are rejected as ACCESS03", () => {
    const prefix = library + pair + view + "function run(" + mutableArray + ",index:uint32,slot:Fin<65536>):void{";
    refuse(prefix + "pair(values[2],values[1+1]);}" + good);
    refuse(prefix + "pair(values[index],values[slot]);}" + good);
    refuse(prefix + "pair(values[2],values[index]);}" + good);
    refuse(prefix + "pair(values[2],values[slot]);}" + good);
    accept(prefix + "view(values[index],values[slot]);}" + good);
    accept(prefix + "pair(values[1+1],values[3]);}" + good);
});

test("reading a subscript after an overlapping cell grant is rejected as ACCESS03", () => {
    const prefix = library + cellsPair + "function run(cells:mut<FixedArray<uint32,65536>>," +
        "other:mut<FixedArray<uint32,65536>>):void{";
    const input = prefix + "cellsPair(cells[0],other[cells[0]]);}" + good;
    const issue = refuse(input);
    assert.equal(issue.span().start(), input.lastIndexOf("cells[0]"));
    assert.equal(issue.related().at(0).span().start(), input.indexOf("cells[0]"));
    accept(prefix + "cellsPair(cells[0],other[cells[1]]);}" + good);
});

test("whole-array and element grants overlap, while separate arrays do not", () => {
    const prefix = library + whole + reverse + "function run(" + mutableArray +
        ",other:mut<FixedArray<int32,65536>>):void{";
    refuse(prefix + "whole(values,values[2]);}" + good);
    refuse(prefix + "reverse(values[2],values);}" + good);
    accept(prefix + "whole(other,values[2]);}" + good);
    accept(prefix + "reverse(values[2],other);}" + good);
});
