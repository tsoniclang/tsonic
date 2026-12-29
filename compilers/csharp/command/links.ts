import type { SourceType } from "@command/project/question";
import { assemblyInstance } from "../src/layout/platform";
import { Answer, OmittedInput, OmittedType } from "@command/project/answer";
import { Library } from "../reader/describe";
import { Unknown, None, Required, AboveMinimum, type ConditionEvidence } from "@source/conditions";
import { readerCondition } from "../reader/conditions";
import { Item } from "../reader/links";

function condition(row: Item, answer: mut<Answer>, subject: string, position: uint32): void {
    const evidence: ConditionEvidence = readerCondition(row, subject, position);
    if (is<Unknown>(evidence)) {
        return;
    }
    if (is<Required>(evidence)) {
        answer.requires(row.id, subject, position, "required", null);
    } else if (is<None>(evidence)) {
        answer.requires(row.id, subject, position, "nothing", null);
    } else {
        const statement = evidence.condition;
        if (is<AboveMinimum>(statement)) {
            answer.requires(row.id, subject, position, "minimum", null);
        } else {
            answer.requires(row.id, subject, position, "text", statement.text);
        }
    }
}

function facts(row: Item, answer: mut<Answer>): void {
    if (row.condition !== null) {
        condition(row, answer, "whole", 0);
    }
    for (const fact of row.facts) {
        if (fact.name === "thread") {
            answer.thread(row.id, fact.value, fact.position);
        } else if (fact.name === "requires") {
            if (row.condition === null || fact.subject !== "whole" || fact.position !== 0) {
                condition(row, answer, fact.subject, fact.position);
            }
        } else if (fact.name === "writes") {
            answer.writes(row.id, fact.subject, fact.position, fact.value, fact.other);
        } else if (fact.name === "calls") {
            answer.calls(row.id, fact.subject, fact.position, fact.value);
        } else {
            answer.fact(row.id, fact.subject, fact.position, fact.name, fact.value);
        }
    }
}

function item(row: Item, answer: mut<Answer>): void {
    if (row.type) {
        answer.type(row.id, row.name, row.link.owner, row.text);
    } else if (row.owner.isEmpty()) {
        answer.item(row.id, row.name, row.link.name, row.text);
    } else {
        answer.member(row.id, row.link.name, row.text);
    }
    facts(row, answer);
}

// Each reference-only head is described just once. Its own module keeps
// equal simple names from different namespaces out of one declaration scope.
function references(lib: Library, declared: mut<Set<string>>, answer: mut<Answer>): void {
    let writing = false;
    for (const row of lib.references) {
        if (row.type) {
            writing = declared.insert(row.id);
            if (writing) {
                answer.module(assemblyInstance, "reference/" + row.id, row.link.owner, lib.content);
            }
        }
        if (writing) {
            item(row, answer);
        }
    }
}

function pointerType(lib: Library, pointer: SourceType, answer: mut<Answer>): void {
    for (const row of lib.items) {
        let needed = row.link.result === "Pointer";
        for (const part of row.link.conversions) {
            if (part === "Pointer") {
                needed = true;
            }
        }
        if (needed) {
            answer.referSource("Pointer", pointer.instance, pointer.module, pointer.exported);
            return;
        }
    }
}

export function publish(modules: Library[], pointer: SourceType, answer: mut<Answer>): void {
    let declared = new Set<string>();
    for (const lib of modules) {
        for (const row of lib.items) {
            if (row.type) {
                declared.insert(row.id);
            }
        }
    }
    for (const lib of modules) {
        references(lib, declared, answer);
    }
    let published = new Set<string>();
    for (const lib of modules) {
        answer.module(assemblyInstance, lib.module, lib.module, lib.content);
        for (const binding of lib.bindings) {
            answer.binding(binding.id, binding.owner, binding.name, binding.form, binding.arity);
        }
        pointerType(lib, pointer, answer);
        for (const row of lib.references) {
            if (row.type) {
                answer.refer(row.name, row.id);
            }
        }
        let writing = true;
        for (const row of lib.items) {
            if (row.type) {
                writing = published.insert(row.id);
                if (!writing) {
                    answer.pass(row.name, row.id);
                }
            }
            if (writing || (row.owner.isEmpty() && !row.type)) {
                item(row, answer);
            }
        }
        for (const absent of lib.omissions) {
            const owner = absent.owner;
            if (!owner.isEmpty() && !declared.contains(owner)) {
                continue;
            }
            if (!published.insert(absent.id)) {
                continue;
            }
            const forms: borrow<string[] | null> = absent.forms;
            if (forms === null) {
                answer.omit(absent.id, owner.isEmpty() ? null : owner, absent.name, absent.reason);
            } else {
                let inputs: OmittedInput[] = [];
                for (const form of forms) {
                    if (form.isEmpty()) {
                        inputs.push(new OmittedInput([new OmittedType(null, [], [])]));
                    } else if (form === "#object") {
                        inputs.push(new OmittedInput([new OmittedType(null, [], ["object"])]));
                    } else {
                        inputs.push(new OmittedInput([new OmittedType(form, [], [])]));
                    }
                }
                answer.omitCall(absent.id, owner.isEmpty() ? null : owner, absent.name, inputs, absent.reason);
            }
        }
    }
}
