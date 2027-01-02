// The questions that a generic body asks of a type, and the answers of the types.
//     interface KeepsItems<TSelf, K> { bool Keeps(in TSelf self, K key); }
//     static bool Keeps<TSelf, K>(in TSelf self, K key)
import type { Applied } from "./applied.js";
import type { Routine } from "./routine.js";
import type { Type } from "./type.js";

export class MemberInput {
    readonly name: string;
    // `ref `, `in ` or nothing.
    readonly mode: string;
    // The same in the call of the written function. That one takes a number by value where the interface has `in V`.
    passed: string;
    readonly type: Type;

    constructor(name: string, mode: string, type: Type) {
        this.name = name;
        this.mode = mode;
        this.passed = mode;
        this.type = type;
    }
}

// The one member, as its interface and each type that answers write it.
export class MemberHead {
    readonly name: string;
    readonly result: Type;
    // The value that is asked stands first, unless the member has none.
    readonly inputs: MemberInput[];
    // The parameters of the member itself: Map<U>.
    parameters: string[];
    constraints: string;
    // The type of the first input if some answer needs the executor of the caller.
    executor: string;

    constructor(name: string, result: Type, inputs: owned<MemberInput[]>) {
        this.name = name;
        this.result = result;
        this.inputs = move(inputs);
        this.parameters = [];
        this.constraints = "";
        this.executor = "";
    }
}

// The function that the source declares for the member.
export class CallAnswer {
    readonly applied: Applied;

    constructor(applied: owned<Applied>) {
        this.applied = move(applied);
    }
}

// An operation of C# on the inputs. Its routine has nothing but them and the expression.
export class OperationAnswer {
    readonly routine: Routine;
    readonly value: uint32;

    constructor(routine: owned<Routine>, value: uint32) {
        this.routine = move(routine);
        this.value = value;
    }
}

export class TextAnswer {
    readonly text: string;

    constructor(text: string) {
        this.text = text;
    }
}

export type MemberAnswer = CallAnswer | OperationAnswer | TextAnswer;

// A closed type in the function of the member: if (typeof(T) == typeof(int)) return …;
export class MemberCase {
    // The parameters that the test reads, and the type for each of them.
    readonly parameters: string[];
    readonly types: string[];
    // The member in the types of this answer.
    readonly head: MemberHead;
    readonly answer: MemberAnswer;

    constructor(
        parameters: owned<string[]>,
        types: owned<string[]>,
        head: owned<MemberHead>,
        answer: owned<MemberAnswer>,
    ) {
        this.parameters = move(parameters);
        this.types = move(types);
        this.head = move(head);
        this.answer = move(answer);
    }
}

export class AskedMember {
    // Keeps, and KeepsItems for the interface.
    readonly name: string;
    // The type that answers, and those of the interface in the source: TSelf, K, V.
    readonly parameters: string[];
    // where K : struct, KeyItems<K>
    constraints: string;
    readonly head: MemberHead;
    // Some struct of the program answers, so the member has an interface.
    contract: boolean;
    // Some other type answers, so the member has a function.
    asked: boolean;
    // A test that no listed type passes is false.
    test: boolean;
    cases: MemberCase[];

    constructor(name: string, parameters: owned<string[]>, head: owned<MemberHead>) {
        this.name = name;
        this.constraints = "";
        this.parameters = move(parameters);
        this.head = move(head);
        this.contract = false;
        this.asked = false;
        this.test = false;
        this.cases = [];
    }
}

// A struct of the program with the member: bool KeepsItems<Above, int>.Keeps(in Above self, int key) => …;
export class OwnAnswer {
    // The struct.
    readonly home: uint32;
    // KeepsItems<Above, int>
    readonly contract: string;
    readonly head: MemberHead;
    readonly answer: MemberAnswer;

    constructor(home: uint32, contract: string, head: owned<MemberHead>, answer: owned<MemberAnswer>) {
        this.home = home;
        this.contract = contract;
        this.head = move(head);
        this.answer = move(answer);
    }
}

// struct Number4 : Number<uint> { public uint Value => 4U; }
// struct Number<N1> : Number<uint> where N1 : struct, Number<uint> { public uint Value => default(N1).Value - 1U; }
export class NumberStruct {
    readonly name: string;
    readonly type: string;
    parameters: string[];
    constraints: string;
    readonly value: OperationAnswer;

    constructor(name: string, type: string, value: owned<OperationAnswer>) {
        this.name = name;
        this.type = type;
        this.parameters = [];
        this.constraints = "";
        this.value = move(value);
    }
}

// What ends a result that nobody uses. A task runs in the background and the function reports its failure.
export class Discarded {
    readonly report: uint32 | null;
    readonly executor: string;

    constructor(report: uint32 | null, executor: string) {
        this.report = report;
        this.executor = executor;
    }
}
