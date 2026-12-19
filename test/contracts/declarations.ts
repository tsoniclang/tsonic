import type { CheckedSource, SourceProject } from "@tsonic/host";

type Use = NonNullable<ReturnType<CheckedSource["read"]>>;
type Selection<Kind extends Use["operation"]["kind"]> = Extract<Use["operation"], { kind: Kind }>;
type Delivery = Selection<"invocation">["call"]["bindings"][number];
type Environment = SourceProject["environment"];
type Provider = NonNullable<Environment["providers"]>[number];
type Expect<Condition extends true> = Condition;
type Reject<Condition extends false> = Condition;
type Fits<Value, Required> = [Value] extends [never] ? false : [Value] extends [Required] ? true : false;

export type Boundary = [
    Expect<Fits<Use["node"], Parameters<CheckedSource["read"]>[0]>>,
    Reject<Fits<Use["node"], Use["type"]>>,
    Reject<Fits<Use["type"], Use["node"]>>,
    Reject<Fits<{ kind: "definition"; definition: Use["node"]; substitutions: [] }, Use["context"]>>,
    Reject<Fits<Omit<Provider, "owner">, Provider>>,
    Reject<Fits<Omit<Provider, "packageVersion">, Provider>>,
    Reject<Fits<Omit<Provider, "fileName">, Provider>>,
    Reject<Fits<"extension", Environment["bundle"]>>,
    Expect<Fits<"int128" | "float32", Selection<"binary">["domain"]>>,
    Reject<Fits<"boolean", Selection<"binary">["domain"]>>,
    Reject<Fits<"float32", Selection<"index">["domain"]>>,
    Reject<Fits<"out", Selection<"access">["access"]["permission"]>>,
    Reject<Fits<"shared", Selection<"location">["mode"]>>,
    Reject<Fits<Omit<Selection<"static-choice">, "taken">, Use["operation"]>>,
    Reject<Fits<Omit<Selection<"reference">, "binding">, Use["operation"]>>,
    Reject<Fits<{ kind: "read" }, Selection<"member">["action"]>>,
    Reject<Fits<{ kind: "element"; parameter: 0; argument: Use["node"]; destination: "single" }, Delivery>>,
    Expect<Fits<{ kind: "omitted"; parameter: 0 }, Delivery>>,
];
