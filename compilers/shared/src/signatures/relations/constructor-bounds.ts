// Whether a type constructor accepts what `typefn<[A, B]>` permits, and whether the arguments of `F<X>` fulfil its entries.
import type { DiagnosticCode } from "../../diagnostics/detail.js";
import { issueBOUND01, issueKIND02, issueSEND01 } from "../../diagnostics/codes.js";
import { chargeConformance } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { entriesOf } from "../../names/bindings/arguments.js";
import { typeParameters } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { IdList } from "../../base/identity/list.js";
import { kindVariable, kindVoid, kindWildcard } from "../../types/domains/domains.js";
import { type TypeId, type TypeRow, Variable } from "../../types/rows/type-rows.js";
import { Filled, permitsValue, ThreadInput } from "../contracts/applications.js";
import type { Headers } from "../contracts/completed.js";
import { Application, ConstructorUse } from "../inputs/kinds.js";
import { meetsShape } from "./shape-bounds.js";

const asksMore = "It does not take every type that can be given to it here. Its bound asks for more.";

// The first missing capability, also checked for arguments to a type constructor.
function unmet(
    bindings: Bindings,
    headers: mut<Headers>,
    filled: Filled,
    site: Span,
    reports: mut<Reports>,
): DiagnosticCode | null {
    if (!permitsValue(headers.types(), filled.parameter, filled.actual, reports, site)) {
        return issueBOUND01;
    }
    const input = new ThreadInput(filled.actual, site);
    if (!headers.permitsThreads(bindings.syntax(), filled.parameter, input, reports)) {
        return issueSEND01;
    }
    if (headers.missing(bindings, filled, site, reports) !== null || reports.stopped()) {
        return issueBOUND01;
    }
    return meetsShape(bindings, headers, filled, site, reports) ? null : issueBOUND01;
}

// A type constructor that is given for a type parameter.
export class GivenConstructor implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly parameter: Variable;

    constructor(type: TypeId, parameter: Variable) {
        this.type = type;
        this.parameter = parameter;
    }
}

// The bound of the constructor that not every argument fulfils that its place permits: the interface in it, otherwise the whole type
// parameter. Null if there is none.
function misfit(
    bindings: Bindings,
    headers: mut<Headers>,
    use: GivenConstructor,
    site: Span,
    reports: mut<Reports>,
): NodeId | null {
    const given = use.type;
    const asked = use.parameter;
    const count = headers.types().constructorArity(given);
    if (count === 0) {
        return null;
    }
    const open = headers.types().kind(given).same(kindVariable);
    const parameter = open ? headers.types().variable(given) : null;
    if (parameter !== null && !headers.types().bounds.hasEntries(parameter.declaration, parameter.position)) {
        return null;
    }
    const owner = parameter === null ? headers.types().constructorInfo(given).declaration : parameter.declaration;
    const list = typeParameters(bindings.syntax(), bindings.definition(owner));
    if (list === null) {
        throw new Error("Missing type parameters");
    }
    if (!reports.admitWork(chargeConformance, count, site)) {
        return null;
    }
    let hidden = new IdList<TypeRow>();
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const position = headers.types().bounds.entry(asked.declaration, asked.position, slot);
        hidden.append(headers.editTypes().parameter(asked.declaration, position));
    }
    const scope = parameter === null ? headers.editTypes().environment(owner, hidden, null) : null;
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const position = parameter === null ? slot : headers.types().bounds.entry(owner, parameter.position, slot);
        const filled = new Filled(new Variable(owner, position, false), hidden.at(slot), scope, null);
        if (unmet(bindings, headers, filled, site, reports) === null) {
            continue;
        }
        if (reports.stopped()) {
            return null;
        }
        const bound = headers.missing(bindings, filled, site, reports);
        return bound ?? bindings.syntax().child(list, parameter === null ? slot : parameter.position);
    }
    return null;
}

// Whether the constructor takes every argument that its place permits. Also false if the work is refused.
export function takesAll(
    bindings: Bindings,
    headers: mut<Headers>,
    use: GivenConstructor,
    site: NodeId,
    reports: mut<Reports>,
): boolean {
    const syntax = bindings.syntax();
    const unmet = misfit(bindings, headers, use, syntax.span(site), reports);
    if (reports.stopped()) {
        return false;
    }
    if (unmet === null) {
        return true;
    }
    reports.report(Finding.hinted(issueKIND02.diagnostic, syntax.span(site), syntax.span(unmet), asksMore));
    return false;
}

function checkUse(bindings: Bindings, headers: mut<Headers>, use: ConstructorUse, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    const owner = use.parameter.declaration;
    const list = entriesOf(syntax, use.binder);
    if (list === null) {
        throw new Error("Missing entries");
    }
    const count = syntax.childCount(list);
    if (syntax.childCount(use.target) !== count + 1) {
        return true;
    }
    if (!reports.admitWork(chargeConformance, count, syntax.span(use.target))) {
        return false;
    }
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        const node = syntax.child(use.target, slot + 1);
        const actual = headers.typeAt(node);
        if (
            actual === null ||
            headers.types().kind(actual).same(kindWildcard) ||
            headers.types().kind(actual).same(kindVoid)
        ) {
            continue;
        }
        const position = headers.types().bounds.entry(owner, use.parameter.position, slot);
        const filled = new Filled(new Variable(owner, position, false), actual, null, null);
        const code = unmet(bindings, headers, filled, syntax.span(node), reports);
        if (code === null) {
            continue;
        }
        if (
            reports.stopped() ||
            !reports.report(Finding.plain(code, syntax.span(node), syntax.span(syntax.child(list, slot))))
        ) {
            return false;
        }
    }
    return true;
}

// The type constructors and the uses `F<X>` that are written in declarations and in bodies. False if the work is refused or no finding is
// taken any more.
export function checkConstructors(
    bindings: Bindings,
    headers: mut<Headers>,
    applications: List<Application | ConstructorUse>,
    reports: mut<Reports>,
): boolean {
    const syntax = bindings.syntax();
    for (let index: uint32 = 0; index < rowCount(applications); index += 1) {
        const application = rowAt(applications, index);
        if (is<ConstructorUse>(application)) {
            if (!checkUse(bindings, headers, application, reports)) {
                return false;
            }
            continue;
        }
        const owner = application.owner;
        for (let slot = application.first(); slot < application.last(syntax); slot += 1) {
            const arity = headers.types().bounds.binderArity(owner, slot);
            if (arity === 0) {
                continue;
            }
            const node = application.site(syntax, slot);
            const given = headers.typeAt(node);
            if (given === null || headers.types().constructorArity(given) !== arity) {
                continue;
            }
            const use = new GivenConstructor(given, new Variable(owner, slot, false));
            if (!takesAll(bindings, headers, use, node, reports) && reports.stopped()) {
                return false;
            }
        }
    }
    return true;
}
