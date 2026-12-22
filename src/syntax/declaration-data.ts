import type { uint32 } from "../platform/core.js";
import { Siblings, type Children } from "./children.js";
import { Constructor, Contract, ContractHeader, Decorator, Field, Link, ModuleConstant, ModuleList, OperatorKey, Parameter,
    Parameters, Routine, RoutineModifiers, TypeAlias, type Declaration } from "./declaration.js";
import { formArrowParameter, formCatchParameter, formClass, formConstructor, formDecorator, formExportList,
    formExternalFunction, formField, formImplements, formImport, formInterface, formLink, formModuleConstant,
    formModulePath, formOperatorKey, formParameter, formPrivate, formPublic, formReadonly, formReceiverParameter,
    formRequirement, formSignatureInput, formStatic, formTypeAlias, formTypeExport, formTypeImport, formTypeLink,
    formTypeParameters, type SyntaxForm } from "./forms.js";
import type { FunctionModifier } from "./modifier.js";

function nameSlot(parts: Children): uint32 {
    let slot: uint32 = parts.has(0, formDecorator) ? 1 : 0;
    if (parts.has(slot, formPrivate) || parts.has(slot, formPublic)) slot += 1;
    if (parts.has(slot, formStatic) || parts.has(slot, formReadonly)) slot += 1;
    return slot;
}

function routine(form: SyntaxForm, parts: Children, exported: boolean, suspension: FunctionModifier | null): Routine {
    const decorator = parts.has(0, formDecorator) ? parts.at(0) : null;
    const restricted = parts.has(decorator === null ? 0 : 1, formPrivate);
    const modifiers = new RoutineModifiers(form, decorator, restricted, suspension, exported);
    const name = nameSlot(parts);
    let start = name + 1;
    const types = parts.has(start, formTypeParameters) ? parts.at(start) : null;
    if (types !== null) start += 1;
    const receiver = parts.has(start, formReceiverParameter) ? parts.at(start) : null;
    if (receiver !== null) start += 1;
    const body = form.same(formExternalFunction) || form.same(formRequirement) ? null : parts.last();
    const result = parts.count - (body === null ? 1 : 2);
    const inputs = new Parameters(types, receiver, new Siblings(start, result - start));
    return new Routine(parts.at(name), inputs, parts.at(result), body, modifiers);
}

function group(form: SyntaxForm, parts: Children, exported: boolean): Contract {
    const name = nameSlot(parts);
    const types = parts.has(name + 1, formTypeParameters) ? parts.at(name + 1) : null;
    let first = name + (types === null ? 1 : 2);
    const implementations = parts.has(first, formImplements) ? parts.at(first) : null;
    if (implementations !== null) first += 1;
    const header = new ContractHeader(parts.at(name), types, implementations);
    return new Contract(form, header, parts.from(first), exported);
}

export function declaration(form: SyntaxForm, parts: Children, exported: boolean,
    suspension: FunctionModifier | null): Declaration | null {
    if (form.callable()) return routine(form, parts, exported, suspension);
    if (form.same(formModuleConstant)) {
        return new ModuleConstant(parts.at(0), parts.count === 3 ? parts.at(1) : null, parts.last(), exported);
    }
    if (form.same(formClass) || form.same(formInterface)) return group(form, parts, exported);
    if (form.same(formTypeAlias)) {
        const types = parts.has(1, formTypeParameters) ? parts.at(1) : null;
        return new TypeAlias(parts.at(0), types, parts.last(), exported);
    }
    if (form.same(formField)) {
        const name = nameSlot(parts);
        const frozen = name > 0 && parts.has(name - 1, formReadonly);
        return new Field(parts.at(name), parts.last(), parts.has(0, formPrivate), frozen);
    }
    if (form.same(formConstructor)) {
        const name = nameSlot(parts);
        return new Constructor(parts.at(name), new Siblings(name + 1, parts.count - name - 2), parts.last());
    }
    if (form.same(formParameter) || form.same(formReceiverParameter) || form.same(formArrowParameter)
        || form.same(formCatchParameter) || form.same(formSignatureInput)) {
        return new Parameter(form, parts.at(0), parts.optional(1));
    }
    if (form.same(formImport) || form.same(formExportList) || form.same(formTypeImport) || form.same(formTypeExport)) {
        const path = parts.has(parts.count - 1, formModulePath) ? parts.last() : null;
        const links = new Siblings(0, path === null ? parts.count : parts.count - 1);
        return new ModuleList(form, links, path);
    }
    if (form.same(formLink) || form.same(formTypeLink)) return new Link(form, parts.at(0), parts.optional(1));
    if (form.same(formOperatorKey)) return new OperatorKey(parts.at(0), parts.at(1));
    if (form.same(formDecorator)) return new Decorator(parts.at(0));
    return null;
}
