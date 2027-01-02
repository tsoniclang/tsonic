// The structs that answer one member for a type, and the interface of each member.
//     interface HashItems<T> { uint Hash(in T value); }
//     struct HashRow : HashItems<Row> { public uint Hash(in Row value) => Row.Hash(in value); }
import type { Applied } from "./applied.js";
import type { Routine } from "./routine.js";
import type { Type } from "./type.js";

export class PolicyInput {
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

// The one member, as its interface and each struct write it.
export class PolicyHead {
    readonly name: string;
    readonly result: Type;
    // The value that is asked stands first, unless the member has none.
    readonly inputs: PolicyInput[];
    // The parameters of the member itself: Map<U>.
    parameters: string[];
    constraints: string;
    // The type of the first input if some answer needs the executor of the caller.
    executor: string;

    constructor(name: string, result: Type, inputs: owned<PolicyInput[]>) {
        this.name = name;
        this.result = result;
        this.inputs = move(inputs);
        this.parameters = [];
        this.constraints = "";
        this.executor = "";
    }
}

// One type of a static object, with the arguments of the interface and the struct that answers.
export class ObjectCase {
    // int
    readonly type: string;
    // int, int, int
    readonly parameters: string;
    readonly answer: string;

    constructor(type: string, parameters: string, answer: string) {
        this.type = type;
        this.parameters = parameters;
        this.answer = answer;
    }
}

export class PolicyInterface {
    // The types for which a static object answers: MultiplyOf<R>.Default.
    objects: ObjectCase[];
    readonly name: string;
    // The type that answers, and those of the interface in the source: R, K, V.
    readonly parameters: string[];
    // where TItems : struct, Items<T>
    constraints: string;
    readonly head: PolicyHead;

    constructor(name: string, parameters: owned<string[]>, head: owned<PolicyHead>) {
        this.name = name;
        this.objects = [];
        this.constraints = "";
        this.parameters = move(parameters);
        this.head = move(head);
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
    // The type of a static number, for a struct that has nothing else.
    readonly number: string;

    constructor(routine: owned<Routine>, value: uint32, number: string) {
        this.routine = move(routine);
        this.value = value;
        this.number = number;
    }
}

export class TextAnswer {
    readonly text: string;

    constructor(text: string) {
        this.text = text;
    }
}

// A result that nobody uses. A task runs in the background and reports its failure. Every other value ends.
export class DisposalAnswer {
    // The type of the result.
    readonly type: Type;
    // The function that reports a failure. Null for a value that is no task.
    readonly report: uint32 | null;
    // That function needs the executor.
    readonly called: boolean;

    constructor(type: Type, report: uint32 | null, called: boolean) {
        this.type = type;
        this.report = report;
        this.called = called;
    }
}

export type PolicyAnswer = CallAnswer | OperationAnswer | TextAnswer | DisposalAnswer;

export class PolicyRow {
    readonly name: string;
    // Those of the class, for the struct of a generic class.
    readonly parameters: string[];
    readonly constraints: string;
    // HashItems<Row>
    readonly contract: string;
    // Null for a struct with a number, whose text is its value.
    readonly head: PolicyHead | null;
    readonly answer: PolicyAnswer;
    // The struct of the type that has the member itself. Null for a struct of its own.
    home: uint32 | null;

    constructor(
        place: owned<PolicyPlace>,
        contract: string,
        head: owned<PolicyHead | null>,
        answer: owned<PolicyAnswer>,
    ) {
        const { name, parameters, constraints } = move(place);
        this.name = name;
        this.parameters = move(parameters);
        this.constraints = constraints;
        this.contract = contract;
        this.head = move(head);
        this.answer = move(answer);
        this.home = null;
    }
}

export class PolicyPlace {
    readonly name: string;
    readonly parameters: string[];
    readonly constraints: string;

    constructor(name: string, parameters: owned<string[]>, constraints: string) {
        this.name = name;
        this.parameters = move(parameters);
        this.constraints = constraints;
    }
}
