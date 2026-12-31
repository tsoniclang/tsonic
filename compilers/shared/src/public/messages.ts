import { startsAt } from "../platform/strings.js";

// The sentence for each frontend code. Target and command findings have their own text.
export function sentenceOf(code: string): string {
    if (startsAt(code, 0, "I")) {
        return groupI(code);
    }
    if (startsAt(code, 0, "S")) {
        return groupS(code);
    }
    if (startsAt(code, 0, "R")) {
        return groupR(code);
    }
    if (startsAt(code, 0, "B")) {
        return groupB(code);
    }
    if (startsAt(code, 0, "L")) {
        return groupL(code);
    }
    if (startsAt(code, 0, "E")) {
        return groupE(code);
    }
    if (startsAt(code, 0, "K")) {
        return groupK(code);
    }
    if (startsAt(code, 0, "O")) {
        return groupO(code);
    }
    if (startsAt(code, 0, "C")) {
        return groupC(code);
    }
    if (startsAt(code, 0, "N")) {
        return groupN(code);
    }
    if (startsAt(code, 0, "P")) {
        return groupP(code);
    }
    if (startsAt(code, 0, "A")) {
        return groupA(code);
    }
    if (startsAt(code, 0, "T")) {
        return groupT(code);
    }
    if (startsAt(code, 0, "F")) {
        return groupF(code);
    }
    if (startsAt(code, 0, "M")) {
        return groupM(code);
    }
    if (startsAt(code, 0, "U")) {
        return groupU(code);
    }
    if (startsAt(code, 0, "D")) {
        return groupD(code);
    }
    return "";
}

function groupI(code: string): string {
    if (code === "IN01") {
        return "The project has an invalid root, input list or limit configuration.";
    }
    if (code === "IN02") {
        return "A project budget must be an unsigned 32-bit integer.";
    }
    if (code === "IN03") {
        return "A source input has a missing or invalid field.";
    }
    if (code === "IN04") {
        return "Two inputs have the same package and module key.";
    }
    if (code === "IN05") {
        return "The source bytes are not valid UTF-8.";
    }
    if (code === "IN06") {
        return "The requested root has no matching source input.";
    }
    if (code === "IN07") {
        return "A library root was supplied more than once.";
    }
    if (code === "IN08") {
        return "Check the module mapping, its package and its destination.";
    }
    if (code === "IN10") {
        return "This was added after its time, or the description of a library or native file contradicts itself or the file.";
    }
    if (code === "IMPL01") {
        return "An interface member has no matching public instance member.";
    }
    if (code === "IMPL02") {
        return "The implementation signature does not match the interface requirement.";
    }
    if (code === "INDEX01") {
        return "The index is outside the collection bounds.";
    }
    if (code === "INDEX02") {
        return "Use an index type valid for this collection and length.";
    }
    return "";
}

function groupS(code: string): string {
    if (code === "SYN01") {
        return "Close the block comment with */.";
    }
    if (code === "SYN02") {
        return "This character cannot start a token here.";
    }
    if (code === "SYN03") {
        return "The next token does not match the required syntax.";
    }
    if (code === "SYN04") {
        return "Provide a body for this function.";
    }
    if (code === "SYN05") {
        return "Choose a binding name that is not reserved.";
    }
    if (code === "SYN06") {
        return "This is not part of the language here.";
    }
    if (code === "SYN07") {
        return "Check the Unicode escape and its position in the identifier.";
    }
    if (code === "SYN08") {
        return "Check the digits and separators in this numeric literal.";
    }
    if (code === "SYN09") {
        return "Close the string literal. Only a template can go over the end of a line.";
    }
    if (code === "SYN10") {
        return "Use a valid escape sequence in this string.";
    }
    if (code === "SYN11") {
        return "Unknown string escape. Use the character directly or double the backslash.";
    }
    if (code === "SYN12") {
        return "Start the return value on the same line as return, or write return; for a bare return.";
    }
    if (code === "SYN13") {
        return "Write the closing / of the pattern on the same line.";
    }
    if (code === "SYN14") {
        return "This identifier is reserved. Use null for absence.";
    }
    if (code === "SIG01") {
        return "This position needs a value type such as int32 or boolean. It cannot be void, even through a type argument.";
    }
    if (code === "SIG02") {
        return "Each union arm must have a value type.";
    }
    if (code === "SIG03") {
        return "Supply the number of type arguments required by this declaration.";
    }
    if (code === "SIG04") {
        return "This type cannot be applied as a type constructor.";
    }
    if (code === "SIG05") {
        return "This storage position requires a value type.";
    }
    if (code === "SIG06") {
        return "This type contains a recursive path with no finite storage layout.";
    }
    if (code === "SIG07") {
        return "Check the receiver type, access mode and position.";
    }
    if (code === "SIG08") {
        return "This access convention is invalid in this position.";
    }
    if (code === "SIG09") {
        return "The self type is unavailable in this context.";
    }
    if (code === "SIG10") {
        return "Check the placement and expansion of the wildcard type.";
    }
    if (code === "SIG11") {
        return "This type has no size, so it can only be lent.";
    }
    if (code === "SIG12") {
        return "This type needs itself with a larger type argument each time, so it has no end.";
    }
    if (code === "SHAPE01") {
        return "The answer of this has is known: no member of the value has these fields, or every member has them.";
    }
    if (code === "SHAPE02") {
        return "has asks for the fields of a record type, as in has<{ age: int32 }>(x). For another type use is.";
    }
    if (code === "SWITCH01") {
        return "No case takes this type. Add one for it, or default.";
    }
    if (code === "SWITCH02") {
        return "Nothing can reach this case, because the cases before it take everything that it asks for, or the value never has this type.";
    }
    if (code === "SWITCH03") {
        return "A case ends by itself, so leave break out. To end a loop around the switch, give the loop a label and name it: `break rows;`.";
    }
    if (code === "SWITCH04") {
        return "A case that tests a type, fields or null needs a variable, a field or an element with a known index behind switch. Store the value in a const first.";
    }
    if (code === "SWITCH05") {
        return "A case is is<T>, has<…>, null, or a number or a text that the compiler knows: a literal, a constant, or a calculation with them. Use if for another test.";
    }
    if (code === "SUSPEND01") {
        return "The result or an input does not fit a function that waits or yields.";
    }
    if (code === "SUSPEND02") {
        return "This suspension operation is invalid in the enclosing function.";
    }
    if (code === "SUSPEND03") {
        return "Something that is borrowed or locked here cannot stay so while the function waits.";
    }
    if (code === "SEND01") {
        return "The value or its cleanup cannot cross this transfer boundary.";
    }
    return "";
}

function groupR(code: string): string {
    if (code === "REG01") {
        return "This is no pattern.";
    }
    if (code === "REG02") {
        return "Use only the flags i, m and s, each once. The flag u is always on.";
    }
    if (code === "RECORD01") {
        return "The record has a missing, extra or repeated field. To omit a field from an owned source, write const { extra, ...others } = move(a) and spread others.";
    }
    if (code === "RECORD02") {
        return "No member of the expected union fits the literal, or more than one does. If several fit, give a value its type, as in { n: int32(1) }.";
    }
    if (code === "RESULT02") {
        return "Some ways through the function give a value and others end without one. Write the result, or give a value on every way.";
    }
    if (code === "RESULT01") {
        return "The result of this function has to be written. The reason says why.";
    }
    if (code === "RESOURCE01") {
        return "Use an integer, a boolean or a pointer that one atomic word can hold.";
    }
    return "";
}

function groupB(code: string): string {
    if (code === "BIND01") {
        return "This name is already declared in the same scope, or one assignment writes this place twice.";
    }
    if (code === "BIND02") {
        return "No type with this name is visible here.";
    }
    if (code === "BIND03") {
        return "Expanding this type alias leads back to its own definition.";
    }
    if (code === "BIND04") {
        return "No value with this name is visible here.";
    }
    if (code === "BIND05") {
        return "Check the decorator identity and where it is allowed.";
    }
    if (code === "BOUND01") {
        return "The supplied type does not meet its declared bound.";
    }
    if (code === "BODY01") {
        return "A reachable path ends without returning a value.";
    }
    if (code === "BODY02") {
        return "The value does not have the type that this place asks for.";
    }
    if (code === "BODY03") {
        return "An operand has an incompatible type for this operation.";
    }
    if (code === "BODY04") {
        return "This place needs a value of its own, and a value of this type is not copied by itself.";
    }
    if (code === "BODY05") {
        return "This name cannot be a value here. Call the function, write new for a class, or name what the module contains.";
    }
    return "";
}

function groupL(code: string): string {
    if (code === "LINK01") {
        return "The module path does not resolve to an available source.";
    }
    if (code === "LINK02") {
        return "More than one source matches this module path.";
    }
    if (code === "LINK03") {
        return "The selected module does not export this name.";
    }
    if (code === "LINK04") {
        return "Following this re-export leads back to the same binding.";
    }
    if (code === "LINK05") {
        return "The requested type-only binding supplies only a value.";
    }
    if (code === "LINK06") {
        return "Import the value before using it at runtime.";
    }
    if (code === "LINK07") {
        return "No installed library and no library of the target has this name.";
    }
    if (code === "LINK08") {
        return "The file for this target has to offer what the file for all targets says, with the same types and values.";
    }
    if (code === "LINK09") {
        return "This module is unavailable on a required target. Available targets:";
    }
    if (code === "LINK10") {
        return "The library has this, but it cannot be used from Tsonic, or this call could mean a form of it that cannot be used.";
    }
    if (code === "LINK11") {
        return "A target describes only the names that a program asks for, so export * cannot pass on all names of its module. Name them, as in export { File } from.";
    }
    if (code === "FINALLY01") {
        return "A return, break or continue cannot leave a finally block.";
    }
    if (code === "FINALLY02") {
        return "A finally block cannot yield a value.";
    }
    if (code === "LOOP01") {
        return "This jump has no enclosing loop in the current function.";
    }
    if (code === "LOOP02") {
        return "Loop-dependent choices do not converge on a consistent operation.";
    }
    if (code === "LOOP03") {
        return "A loop needs an array, list, slice, map, set, text, sequence or one applicable pair of operators.iterate and operators.next. A for await loop needs an AsyncSequence.";
    }
    if (code === "LOOP04") {
        return "This label names no loop, or a second one.";
    }
    if (code === "LOCAL01") {
        return "This binding may be uninitialized or already consumed.";
    }
    if (code === "LOCAL02") {
        return "This name cannot be assigned. A variable that changes needs let.";
    }
    if (code === "LOCAL03") {
        return "The initializer must produce a value.";
    }
    if (code === "LOAN01") {
        return "This cannot be lent here, or the loan does not allow what is done with it.";
    }
    if (code === "LOAN02") {
        return "This access conflicts with a loan that is still live.";
    }
    return "";
}

function groupE(code: string): string {
    if (code === "ENTRY01") {
        return "Export a main function from the application root.";
    }
    if (code === "ENTRY02") {
        return "The application entry must return void or Task<void>.";
    }
    if (code === "ENTRY03") {
        return "The application entry cannot take parameters.";
    }
    if (code === "ENTRY04") {
        return "The application needs a single unambiguous main function.";
    }
    if (code === "ENTRY05") {
        return "The application entry cannot have type parameters.";
    }
    if (code === "EXTERNAL01") {
        return "Nothing is stated about this function without a body.";
    }
    if (code === "EXTERNAL02") {
        return "What is stated about this function does not fit its type, or something that has to be stated is missing.";
    }
    if (code === "EXTERNAL03") {
        return "This input needs a value from its list that is known without running a function.";
    }
    return "";
}

function groupK(code: string): string {
    if (code === "KIND01") {
        return "Use a valid generic parameter kind and compatible bounds.";
    }
    if (code === "KIND02") {
        return "The type constructor does not match the required kind or arity.";
    }
    if (code === "KIND03") {
        return "Supply a compile-time value of the required type.";
    }
    if (code === "KERNEL01") {
        return "This value cannot be captured by a kernel. Pass numbers, booleans, fixed values or device storage.";
    }
    if (code === "KERNEL02") {
        return "This operation cannot run on a device. Move it outside the kernel or use a device operation.";
    }
    if (code === "KERNEL03") {
        return "The kernel needs a known function. Pass an arrow or the name of a function at each call.";
    }
    if (code === "KERNEL04") {
        return "Every thread of the group must reach this barrier. Use a condition that is the same for the whole group.";
    }
    if (code === "KERNEL05") {
        return "This storage is both read and changed by the kernel. Use cells for all accesses to it. A reassigned buffer counts for all its values. Use separate constants to distinguish them.";
    }
    if (code === "KERNEL06") {
        return "Use a constant name for the feature or a constant message for the error.";
    }
    return "";
}

function groupO(code: string): string {
    if (code === "OP01") {
        return "Use a recognized operator declaration and key.";
    }
    if (code === "OP02") {
        return "Check the visibility and modifiers of the operator.";
    }
    if (code === "OP03") {
        return "The operator signature does not match its operands or result.";
    }
    if (code === "ORIGIN01") {
        return "It has to be clear from which input something borrowed comes.";
    }
    if (code === "ORIGIN02") {
        return "This value may outlive its backing storage or violate the declared origin.";
    }
    return "";
}

function groupC(code: string): string {
    if (code === "CALL01") {
        return "This expression cannot be called.";
    }
    if (code === "CALL02") {
        return "No signature accepts this number of arguments, or an array has another number of elements.";
    }
    if (code === "CALL03") {
        return "The argument does not match its parameter.";
    }
    if (code === "CALL04") {
        return "No single overload is a better match than all the others.";
    }
    if (code === "CALL05") {
        return "This value cannot be used as a constructor.";
    }
    if (code === "CALL06") {
        return "The type arguments cannot be worked out from this call, or two inputs contradict each other.";
    }
    if (code === "CODE01") {
        return "`code` needs a function type and one argument with the text and the types, and it stands where it is called.";
    }
    if (code === "CODE02") {
        return "The text of this `code` is not one plain arrow.";
    }
    if (code === "CODE03") {
        return "What runs in the compiler comes to a `code`, which has no function yet.";
    }
    if (code === "CODE04") {
        return "This cannot stand in the text of a `code`.";
    }
    if (code === "CODE05") {
        return "The names in < and > do not fit the types of this `code`.";
    }
    if (code === "CODE06") {
        return "The package was not asked for this name, because no source has it.";
    }
    if (code === "CODE07") {
        return "The arrow in the text does not fit the function type of this `code`.";
    }
    if (code === "CONST01") {
        return "Constant type inference depends on itself.";
    }
    if (code === "CONST02") {
        return "Evaluating this constant requires its own unfinished value.";
    }
    if (code === "CONST03") {
        return "This cannot be worked out while the program is compiled, or the result cannot be a constant.";
    }
    if (code === "CONST04") {
        return "A required compile-time evaluation failed.";
    }
    if (code === "CAP01") {
        return "This capability cannot be used or claimed here.";
    }
    if (code === "CAP02") {
        return "This declaration cannot supply the claimed capability.";
    }
    if (code === "CAP03") {
        return "The stored fields do not support the claimed capability.";
    }
    if (code === "CAP04") {
        return "The value does not support the requested copy.";
    }
    if (code === "CLOSE01") {
        return "Cleanup reached while closing a sequence cannot suspend again.";
    }
    return "";
}

function groupN(code: string): string {
    if (code === "NUM01") {
        return "The numeric literal does not fit the required type.";
    }
    if (code === "NUM02") {
        return "More than one numeric type fits this literal equally well.";
    }
    if (code === "NUM04") {
        return "The shift count is outside the operand width.";
    }
    return "";
}

function groupP(code: string): string {
    if (code === "PATTERN01") {
        return "The value has no such parts. Test a union first, use names for a record or a class and positions for an array or a list, and write as many names as there are values.";
    }
    if (code === "PATTERN02") {
        return "This default is never used, no field is left for the rest, or the pattern of a module gives no name. Leave it out.";
    }
    if (code === "PATTERN03") {
        return "This value cannot be taken apart, because its parts belong together or to something else.";
    }
    if (code === "PATTERN04") {
        return "`split` makes two parts that need names at once: `const [head, tail] = list.split(at);`. One name can be left out.";
    }
    return "";
}

function groupA(code: string): string {
    if (code === "AST01") {
        return "This can stand only where the compiler runs code.";
    }
    if (code === "AST02") {
        return "An AST cannot show this type.";
    }
    if (code === "AST03") {
        return "An ast input needs a single-expression arrow, a quoted constant or a quoted parameter.";
    }
    if (code === "AST04") {
        return "The code for an ast parameter cannot have this.";
    }
    if (code === "AST05") {
        return "Write ast<F> directly at a named const or a parameter of a function or method with a body.";
    }
    if (code === "AST06") {
        return "The limit for types was reached while following this class for an AST.";
    }
    if (code === "ASSIGN01") {
        return "The place is never null, so the value would never be used.";
    }
    if (code === "ACCESS01") {
        return "This operation changes its value. The variable needs let, or the input mut<T>, and nothing on the way may be read-only.";
    }
    if (code === "ACCESS02") {
        return "A mutable argument must match the storage type exactly.";
    }
    if (code === "ACCESS03") {
        return "Two parts of this statement use the same value, and one of them changes it or takes it away.";
    }
    if (code === "ARROW01") {
        return "Provide a compatible callable type for this arrow function.";
    }
    if (code === "ARROW02") {
        return "The captured value cannot be used with this closure lifetime or access.";
    }
    if (code === "ATTR01") {
        return "Place attr immediately before a declaration that can take this attribute.";
    }
    if (code === "ATTR02") {
        return "Choose a marker and destination allowed here. Check the member or parameter name and any earlier requests.";
    }
    if (code === "ATTR03") {
        return "Supply constant arguments that match one attribute signature and a unique name for a C symbol.";
    }
    return "";
}

function groupT(code: string): string {
    if (code === "TEXT01") {
        return "Use one Unicode scalar that fits in the requested character unit.";
    }
    return "";
}

function groupF(code: string): string {
    if (code === "FIELD01") {
        return "Initialize every field on each successful constructor path.";
    }
    if (code === "FIELD02") {
        return "This member or constructor is inaccessible here.";
    }
    if (code === "FIELD03") {
        return "The receiver is unavailable or would escape before initialization.";
    }
    if (code === "FIELD04") {
        return "There is no member with this name.";
    }
    if (code === "FIELD05") {
        return "Initialize the field before reading it.";
    }
    if (code === "FIELD06") {
        return "The field cannot be changed here. The variable needs let, or the input mut<T>, and nothing on the way may be read-only.";
    }
    if (code === "FIELD07") {
        return "A constructor returns the object it builds. Use a function to choose another object.";
    }
    if (code === "FINISH01") {
        return "Check the finish method declaration and consuming receiver.";
    }
    if (code === "FINISH02") {
        return "A value that somebody has to finish is lost here. Finish it or hand it on, on every path, also after an error or a cancellation.";
    }
    if (code === "FINISH03") {
        return "This use violates the consuming finish contract.";
    }
    return "";
}

function groupM(code: string): string {
    if (code === "MOVE01") {
        return "The source does not grant ownership for this move.";
    }
    if (code === "MOVE02") {
        return "Restore the moved part before using the containing value or leaving it for cleanup.";
    }
    return "";
}

function groupU(code: string): string {
    if (code === "UNSAFE01") {
        return "Acknowledge this unsafe operation at the call site.";
    }
    if (code === "UNSAFE02") {
        return "Write one index or one assignment to an index, or acknowledge a call or construction with a precondition directly.";
    }
    if (code === "UNSAFE03") {
        return "A known argument violates the unsafe operation's precondition.";
    }
    return "";
}

function groupD(code: string): string {
    if (code === "DROP01") {
        return "Check the drop method declaration and receiver.";
    }
    if (code === "DROP02") {
        return "A drop method is invoked by cleanup and cannot be called directly.";
    }
    if (code === "DROP03") {
        return "A drop method must keep its receiver intact and prevent errors from escaping.";
    }
    return "";
}
