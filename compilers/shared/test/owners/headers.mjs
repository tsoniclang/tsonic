// Only the checked caller narrows the alternatives. Node never reads a union tag.
const queries = new Map([
    ["numericTerm", "return types.constant(Scalar.number(domain, bits));"],
    ["Pending.constant", "const need = view.input; return is<NeedConstant>(need) ? need.constant : null;"],
    ["Pending.dependency", "const need = view.input; return is<NeedHeader>(need) ? need.header : null;"],
    ["Pending.withDependency", "return new Pending(view.task, view.position, new NeedHeader(view.site(), key));"],
    ["Pending.withConstant", "return new Pending(view.task, view.position, new NeedConstant(view.site(), id));"],
    ["HeaderState.pending", "return is<Pending>(view) ? view : null;"],
    ["HeaderState.finished", "return is<Finished>(view) ? view.header.declaration : null;"],
    ["HeaderState.failure", "return is<Failed>(view) ? view.site : null;"],
    ["PrerequisiteAnswer.constant", "return new PrerequisiteAnswer(request, new ConstantAnswer(id, term));"],
    ["PrerequisiteAnswer.dependency", "return new PrerequisiteAnswer(request, key);"],
    ["Header.alias", "return is<AliasHeader>(view) ? view.target : null;"],
    ["Header.callable", "return is<CallableHeader>(view) ? view.signature : null;"],
    ["Header.constant", "return is<ConstantHeader>(view) ? view.type : null;"],
    ["Header.field", "return is<FieldHeader>(view) ? view.type : null;"],
    [
        "Headers.refusal",
        "const row = view.at(id); const rules = is<CallableHeader>(row) ? row.external : null; return rules === null ? null : view.rules(rules).effects.unsupported;",
    ],
    [
        "Headers.boundMethod",
        `const row = view.at(declaration);
        if (!is<CallableHeader>(row)) { return null; }
        const receiver = view.types().parameterType(row.signature, 0);
        const bodies = new ArrowBodies();
        let trials = new Trials();
        let context = new Context(bindings, view, bodies, trials, new Unit(declaration, null, null));
        const subject = context.declared(receiver);
        const claims = memberClaims(context, subject, bindings.nameNode(declaration), reports);
        if (claims.count() !== 1) { return null; }
        const member = projectMember(context, receiver, claims.at(0), required, reports);
        return member === null ? null : member.signature;`,
    ],
    ["Header.aggregate", "return is<ClassHeader>(view) ? view.type : null;"],
]);

export function headerProbe({ owner, name }) {
    return queries.get(owner ? owner + "." + name : name);
}
