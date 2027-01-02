import assert from "node:assert/strict";

// Follow references through the five public reads. The host boxes unions with
// build-specific numbers. The typed adapter names their alternatives instead.
const schema = {
    StoreOperand: { old: "Point", saved: "BindingRef" },
    Header: {
        id: "?Body",
        domain: "?Domain",
        form: "?Form",
        signature: "Signature",
        root: "StatementRef",
        initial: "Suspension",
    },
    Signature: {
        receiver: "BindingRef",
        parameters: "BindingRef",
        homes: "InputHome",
        captures: "BindingRef",
        implicit: "Implicit",
    },
    InputHome: { input: "BindingRef", home: "BindingRef" },
    Implicit: { purpose: "?Purpose", binding: "BindingRef" },
    ConstructorBody: { receiver: "BindingRef" },
    Task: { prefix: "?TaskPrefix" },
    Binding: { scope: "ScopeRef", declaration: "StatementRef", storage: "StorageFacts" },
    StorageFacts: { support: "Support" },
    Support: { part: "?Component", backing: "Location" },
    Location: { root: "?Root", path: "?Component" },
    SavedIndex: { index: "?Index" },
    Statement: { kind: "?Statement" },
    Sequence: { scope: "ScopeRef", children: "StatementRef", enter: "Point", fallthrough: "Point" },
    Evaluate: { value: "Use" },
    Declare: { binding: "BindingRef", initial: "Use", complete: "Point" },
    Destructure: { source: "Use", count: "BindingRef", skipped: "BindingRef", parts: "Part", complete: "Point" },
    Part: { selector: "Use", binding: "BindingRef", acquire: "Point" },
    PatternCheck: { limit: "Use", check: "Point", delivery: "PatternDelivery" },
    PatternDelivery: { staged: "BindingRef", binding: "BindingRef", acquire: "Point" },
    Store: {
        previous: "StoreOperand",
        place: "Use",
        value: "Use",
        replace: "Point",
        install: "Point",
        condition: "Condition",
    },
    Condition: { old: "Point", decision: "Point" },
    Update: {
        place: "Use",
        old: "Point",
        saved: "BindingRef",
        right: "Use",
        compute: "Point",
        replace: "Point",
        install: "Point",
    },
    Split: { source: "Use", at: "Use", left: "BindingRef", right: "BindingRef", begin: "Point", end: "Point" },
    Branch: { test: "Use", yes: "StatementRef", no: "StatementRef" },
    Choose: { subject: "Use", arms: "Arm", miss: "StatementRef" },
    Arm: { keys: "Use", guard: "Use", body: "StatementRef", labelPoints: "Point", decision: "Point" },
    Loop: {
        initial: "StatementRef",
        test: "Use",
        exhausted: "Point",
        body: "StatementRef",
        step: "StatementRef",
        onContinue: "Point",
        onBreak: "Point",
    },
    Traversal: {
        source: "Use",
        protocol: "?Protocol",
        request: "Point",
        waiting: "Suspension",
        item: "BindingRef",
        deliver: "ItemDelivery",
        body: "StatementRef",
        onContinue: "Point",
        onBreak: "Point",
        exhausted: "Point",
        close: "Use",
    },
    Elements: { index: "BindingRef" },
    Scalars: { index: "BindingRef" },
    Cursor: { advance: "Use" },
    ItemDelivery: { point: "Point", access: "?DeliveryAccess" },
    Protected: {
        body: "StatementRef",
        handler: "CatchAt",
        finalizer: "StatementRef",
        pending: "BindingRef",
        after: "Point",
    },
    ReturnValue: { value: "Use", leave: "Point", install: "Point" },
    ThrowValue: { error: "Use", leave: "Point" },
    BreakLoop: { loop: "StatementRef", leave: "Point" },
    CloseBody: { leave: "Point" },
    ContinueLoop: { loop: "StatementRef", leave: "Point" },
    Offer: { value: "Use", transfer: "Point", waiting: "Suspension" },
    Expression: { kind: "?Expression", place: "Location", kernel: "?Kernel" },
    Read: { root: "?Root", acquire: "Point" },
    Projection: { base: "Use", part: "?Part", acquire: "Point" },
    Element: { selector: "Use", bounds: "Point" },
    TypeTest: { value: "Use" },
    Cast: { value: "Use" },
    Literal: { install: "Point" },
    Scalar: { left: "Use", right: "Use", compute: "Point" },
    Negate: { value: "Use" },
    Compare: { left: "Use", subject: "?Subject", right: "Use" },
    Prefix: { effects: "Use", result: "Use" },
    ArmInstalls: { yes: "Point", no: "Point" },
    Conditional: { test: "Use", yes: "Use", no: "Use", installs: "ArmInstalls" },
    ShortCircuit: { left: "Use", right: "Use", installs: "ArmInstalls" },
    Coalesce: { left: "Use", fallback: "Use", acquire: "Point", installs: "ArmInstalls" },
    Initializer: { value: "Use", install: "Point" },
    AppendRange: { source: "Use", install: "Point" },
    FieldGroup: { source: "Use", binding: "BindingRef", fields: "Initializer", parts: "BindingRef" },
    Construct: { receiver: "BindingRef", parts: "?Construction", complete: "Point" },
    Interpolate: { parts: "Use" },
    FunctionValue: { functionId: "?Function", captures: "Use", complete: "Point" },
    Call: {
        target: "Invocation",
        callee: "Use",
        receiver: "Use",
        inputs: "Use",
        handoff: "Point",
        invoke: "Point",
        bounds: "Point",
    },
    Invocation: { target: "?Target", domain: "?Domain", signature: "?Signature" },
    MachineTarget: { operation: "?Machine" },
    ListAction: { action: "?ListMethod" },
    Atomic: { action: "?Atomic" },
    Load: { order: "?Order" },
    AtomicStore: { order: "?Order" },
    Exchange: { order: "?Order" },
    CompareExchange: { order: "?Order", failure: "?Order" },
    FetchAdd: { order: "?Order" },
    DispatchSlot: { suppliers: "?Function" },
    Callable: { known: "?Function" },
    Start: { task: "Use" },
    Wait: { task: "Use", waiting: "Suspension" },
    Separation: { point: "Point" },
    Use: {
        expression: "ExpressionRef",
        access: "?Access",
        place: "Location",
        observe: "Point",
        convert: "Point",
        save: "BindingRef",
        dropped: "BindingRef",
        selectors: "BindingRef",
        support: "Support",
        separated: "Separation",
        wholeBacking: "Location",
        activation: "?Activation",
        handoff: "Point",
        decision: "Point",
    },
    Deferred: { child: "ExpressionRef" },
    Simultaneous: { children: "ExpressionRef" },
    Event: {
        point: "Point",
        phase: "Phase",
        check: "?Check",
        outcomes: "?Contexts",
        separations: "Location",
        giveTo: "StatementRef",
    },
    MeasuredLength: { base: "ExpressionRef", at: "Point", binding: "BindingRef" },
    BoundCheck: { index: "?Limit", length: "?Limit", policy: "?Policy" },
    Contexts: {},
    Outcomes: {
        context: "Context",
        completed: "?Outcome",
        failed: "?Outcome",
        left: "?Outcome",
        yes: "?Outcome",
        no: "?Outcome",
        exhausted: "?Outcome",
        closed: "?Outcome",
        replacement: "EntryKey",
    },
    ContinueHere: { next: "Point" },
    Path: { transfer: "Departure" },
    Departure: {
        entry: "EntryKey",
        context: "Context",
        pending: "Pending",
        crossed: "ScopeRef",
        arrival: "?Arrival",
        continuation: "?Arrival",
    },
    Context: { waiting: "Waiting", closing: "Point" },
    Waiting: { protect: "Point", pending: "Pending", resume: "?Arrival", closing: "Point" },
    Pending: { reason: "?Reason", payload: "BindingRef" },
    BreakTo: { loop: "StatementRef" },
    ContinueAt: { loop: "StatementRef" },
    CatchAt: { handler: "StatementRef", body: "StatementRef", error: "BindingRef" },
    FinalizeAt: { body: "StatementRef" },
    Guard: { scope: "ScopeRef" },
    Change: { guard: "Guard", unless: "Guard" },
    Suspension: {
        point: "Point",
        immediate: "ImmediateProducer",
        ready: "Point",
        pending: "Point",
        resume: "Point",
        cases: "Resumption",
    },
    ImmediateProducer: { call: "ExpressionRef", body: "?Body" },
    Resumption: {
        outstanding: "BindingRef",
        offer: "BindingRef",
        live: "BindingRef",
        support: "Support",
        deliveries: "?Delivery",
    },
    Entry: {
        key: "EntryKey",
        scope: "ScopeRef",
        sample: "Guard",
        changes: "Change",
        start: "?Start",
        success: "?Success",
        onFailure: "Departure",
        failure: "?Failure",
        install: "InstallValue",
    },
    EnterCleanup: { scope: "ScopeRef", entry: "EntryKey" },
    StepRef: { plan: "GeneralRef" },
    InstallValue: { destination: "Location", source: "?Index", at: "Point" },
    Region: { scope: "ScopeRef", enter: "Point", initial: "Change", form: "?Region" },
    Ordered: { ends: "OrderedEnd" },
    OrderedEnd: { work: "?Work", condition: "Guard", before: "Change", activeFrom: "?Acquisition" },
    General: { steps: "?Step" },
    Guarded: { sample: "Guard", yes: "StepRef", no: "StepRef", join: "StepRef" },
    Action: { work: "?Work", before: "Change", success: "StepRef", failure: "Departure" },
    EndValue: { value: "Location", hook: "?Hook" },
    EndRange: { source: "BindingRef", bounds: "Point" },
    EndOffer: { value: "BindingRef" },
    ReleaseStorage: { binding: "BindingRef" },
    Install: { entry: "EntryKey" },
};

const families = new Map([
    ["StatementRef", "s"],
    ["ExpressionRef", "x"],
    ["BindingRef", "b"],
    ["ScopeRef", "scope"],
    ["EntryKey", "entry"],
    ["GeneralRef", "plan"],
]);

// Each name is allocated on first use, before descending into a row. Back
// edges, repeated paths and alternate contexts reuse a name, never a subtree.
function renderer(api, body) {
    const ids = new Map([...families.keys()].map(k => [k, new Map()]));
    const queue = [];
    function ref(kind, id) {
        assert.equal(id.owner.serial, body.owner.serial, kind);
        const names = ids.get(kind);
        const n = id.position;
        assert.ok(Number.isSafeInteger(n) && n >= 0, kind);
        if (!names.has(n)) {
            const name = families.get(kind) + names.size;
            names.set(n, name);
            queue.push({ kind, id, name });
        }
        return names.get(n);
    }

    function render(value, kind) {
        if (value === null) {
            return "-";
        }
        if (Array.isArray(value)) {
            return "[" + value.map(item => render(item, kind)).join(", ") + "]";
        }
        if (typeof value !== "object") {
            return typeof value === "bigint" ? value + "n" : JSON.stringify(value);
        }
        if (families.has(kind)) {
            return ref(kind, value);
        }
        if (kind === "Point") {
            return ref(api.variantOccurrence(value.node), value.node.value) + "." + value.phase;
        }
        if (kind === "Phase") {
            return api.phaseName(value);
        }
        if (kind?.startsWith("?")) {
            const variant = api["variant" + kind.slice(1)](value);
            assert.ok(Object.hasOwn(value, "value"), kind);
            if (variant === "Contexts") {
                return render(value.value, "Outcomes");
            }
            if (families.has(variant) || variant === "Point") {
                return render(value.value, variant);
            }
            const text = render(value.value, variant);
            return text === "{}" ? variant : variant + text;
        }
        assert.ok(!Object.hasOwn(value, "tag"), "Unclassified union in " + kind);
        assert.ok(
            !Object.hasOwn(value, "owner") || !Object.hasOwn(value, "position"),
            "Unclassified reference in " + kind,
        );
        const fields = Object.entries(value);
        if (fields.length === 1 && fields[0][0] === "label") {
            return value.label;
        }
        if (fields.length === 1 && fields[0][0] === "position") {
            return "#" + value.position;
        }
        return "{" + fields.map(([key, item]) => key + "=" + render(item, schema[kind]?.[key])).join(" ") + "}";
    }

    return { ids, queue, ref, render };
}

export function bodyText(api, body) {
    const plan = api.textCleanup(body);
    assert.equal(plan.owner.serial, body.owner.serial);
    const { ids, queue, ref, render } = renderer(api, body);
    const { id, number, domain, definition, form, signature, root, canSuspend, initial, cost, taskLoss } = body;
    const lines = [
        "body " +
            render(
                { id, number, domain, definition, form, signature, root, canSuspend, initial, cost, taskLoss },
                "Header",
            ),
    ];
    function node(name, row, kind) {
        const { events, ...data } = row;
        lines.push(name + " " + render(data, kind));
        for (const event of events) {
            lines.push("  " + render(event, "Event"));
        }
    }
    function expand(start) {
        for (let next = start; next < queue.length; next++) {
            const { id, kind, name } = queue[next];
            switch (kind) {
                case "StatementRef":
                    node(name, api.textStatement(body, id), "Statement");
                    break;
                case "ExpressionRef":
                    node(name, api.textExpression(body, id), "Expression");
                    break;
                case "BindingRef":
                    lines.push(name + " " + render(api.textBinding(body, id.position), "Binding"));
                    break;
                case "EntryKey": {
                    const entry = plan.entries[id.position];
                    assert.equal(entry.key.position, id.position);
                    lines.push(name + " " + render(entry, "Entry"));
                    break;
                }
                case "ScopeRef": {
                    const region = plan.regions[id.position];
                    assert.notEqual(region, undefined, "missing region");
                    if (region !== null) {
                        assert.equal(region.scope.position, id.position);
                    }
                    lines.push(name + " " + render(region, "Region"));
                    break;
                }
                case "GeneralRef": {
                    const general = plan.generals[id.position];
                    assert.ok(general, "missing general plan");
                    lines.push(name + " " + render(general, "General"));
                    break;
                }
            }
        }
    }
    expand(0);
    // Some physical homes have no executable reader. Include them, as well
    // as empty lexical regions and all suffixes of the projected plan.
    const first = queue.length;
    for (const [kind, rows] of [
        ["BindingRef", body.bindings],
        ["ScopeRef", plan.regions],
        ["EntryKey", plan.entries],
        ["GeneralRef", plan.generals],
    ]) {
        for (let position = 0; position < rows.length; position++) {
            ref(kind, { owner: body.owner, position });
        }
        assert.equal(ids.get(kind).size, rows.length, kind);
    }
    expand(first);
    return lines.join("\n") + "\n";
}
