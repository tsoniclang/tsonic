import type { uint32 } from "../platform/core.js";
import type { Children } from "./children.js";
import { formAmpAssign, formAssign, formBlock, formCatch, formConst, formExpressionStatement, formFinally,
    formFor, formForUpdate, formIf, formLet, formMinusAssign, formPercentAssign, formPipeAssign, formPlusAssign,
    formReturn, formShiftLeftAssign, formShiftRightAssign, formSlashAssign, formStarAssign, formThrow,
    formTry, formUninitializedLet, formUsing, formWhile, formXorAssign, formYield, type SyntaxForm } from "./forms.js";
import { Assignment, Block, Branch, Evaluation, Finalizer, ForLoop, Handler, Local, Protected, Return,
    Uninitialized, WhileLoop, type Statement } from "./statement.js";

function forLoop(parts: Children): ForLoop {
    const initial = parts.has(0, formLet) || parts.has(0, formConst) || parts.has(0, formUninitializedLet)
        || parts.has(0, formExpressionStatement);
    const initializer = initial ? parts.at(0) : null;
    const slot: uint32 = initial ? 1 : 0;
    const update = parts.count > 1 && parts.has(parts.count - 2, formForUpdate) ? parts.at(parts.count - 2) : null;
    const end = parts.count - (update === null ? 1 : 2);
    const test = slot < end ? parts.at(slot) : null;
    return new ForLoop(initializer, test, update, parts.last());
}

function assignment(form: SyntaxForm): boolean {
    return form.same(formAssign) || form.same(formPlusAssign) || form.same(formMinusAssign)
        || form.same(formStarAssign) || form.same(formSlashAssign) || form.same(formPercentAssign)
        || form.same(formPipeAssign) || form.same(formAmpAssign) || form.same(formXorAssign)
        || form.same(formShiftLeftAssign) || form.same(formShiftRightAssign);
}

export function statement(form: SyntaxForm, parts: Children): Statement | null {
    if (form.same(formBlock)) return new Block(parts.from(0));
    if (form.same(formIf)) return new Branch(parts.at(0), parts.at(1), parts.optional(2));
    if (form.same(formWhile)) return new WhileLoop(parts.at(0), parts.at(1));
    if (form.same(formFor)) return forLoop(parts);
    if (form.same(formTry)) {
        const handler = parts.has(1, formCatch) ? parts.at(1) : null;
        return new Protected(parts.at(0), handler, parts.optional(handler === null ? 1 : 2));
    }
    if (form.same(formCatch)) return new Handler(parts.count === 2 ? parts.at(0) : null, parts.last());
    if (form.same(formFinally)) return new Finalizer(parts.at(0));
    if (form.same(formReturn)) return new Return(parts.optional(0));
    if (form.same(formLet) || form.same(formConst) || form.same(formUsing)) {
        return new Local(form, parts.at(0), parts.count === 3 ? parts.at(1) : null, parts.last());
    }
    if (form.same(formUninitializedLet)) return new Uninitialized(parts.at(0), parts.at(1));
    if (form.same(formExpressionStatement) || form.same(formThrow) || form.same(formYield)
        || form.same(formForUpdate)) return new Evaluation(form, parts.at(0));
    if (assignment(form)) return new Assignment(form, parts.at(0), parts.at(1));
    return null;
}
