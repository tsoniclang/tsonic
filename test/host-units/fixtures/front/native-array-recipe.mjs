import assert from "node:assert/strict";
import { propertyRows } from "./checked-module.mjs";

export async function checkedNativeArrayRecipes(fixture, program, source, typeExpansion, queryModule) {
  const { OpenedProgram } = await import("../../../../packages/host/dist/front/handles.js");
  const checked = OpenedProgram.checked(program);
  const { ast } = checked;
  const file = OpenedProgram.file(program, queryModule).file;
  const { checker, typeShape } = checked.getSourceFileQueries(file);
  const { types, typeWork, interfaceDescriptionOf } = source;
  const form = type => fixture.types.readType(types, type);
  const signatureOf = signature => fixture.types.readSignature(types, signature);
  const nodeOf = native => {
    const path = ast.getFileName(ast.getSourceFile(native));
    const module = OpenedProgram.moduleAt(program, path);
    const authored = OpenedProgram.syntax(program).get(path)?.outcome;
    assert.equal(authored?.kind, "numbered", "an actual native declaration needs its independently captured syntax");
    const id = authored.numbering.ids.get(native);
    const owned = source.modules.find(row => row.module.module === module);
    const declaration = owned.module.items.find(item => item.node === id);
    assert.ok(declaration);
    const node = owned.nodes[id];
    assert.equal(node.id, declaration.node);
    return { node, definition: declaration.definition };
  };
  const application = (nativeType, type, element) => {
    assert.ok(nativeType);
    const target = typeShape.getTypeReferenceTarget(nativeType);
    const acquired = typeShape.acquireInterfaceApplication(nativeType, target, () => null);
    assert.equal(acquired.kind, "complete");
    assert.equal(acquired.value.source === nativeType && acquired.value.target === target, true);
    const native = acquired.value;
    const carrier = form(type);
    assert.equal(carrier.kind, "array");
    assert.equal(carrier.readonly, native.nativeArrayReadonly);
    assert.equal(carrier.element, element);
    assert.equal(native.arguments.length, 1);
    const [slot] = native.arguments;
    assert.equal(slot.scope, "local");
    const originals = typeShape.acquireInterfaceDeclarations(native.target, () => null);
    assert.equal(originals.kind, "complete");
    const definitions = originals.value.map(declaration => nodeOf(declaration).definition);
    const description = interfaceDescriptionOf(definitions[0]);
    assert.ok(description);
    assert.deepEqual(description.group.definitions, definitions);
    assert.equal(description.group.slots.length, 1);
    const parameters = checker.getSymbolDeclarations(checker.getTypeSymbol(slot.parameter)).map(native => nodeOf(native).definition);
    assert.deepEqual(description.group.slots[0], { scope: "local", parameters });
    return { nativeType, target, slot, element, originals: originals.value, description };
  };
  const method = (receiver, name, declaration) => {
    const property = propertyRows(typeShape, receiver.nativeType).find(row => row.name === name);
    assert.ok(property);
    const original = checker.getSymbolValueDeclaration(property.symbol);
    assert.equal(receiver.originals.includes(ast.parent(original)), true);
    const { node, definition } = nodeOf(original);
    if (declaration !== undefined) assert.equal(node === declaration, true);
    const [native] = typeShape.getCallSignatures(property.type);
    assert.ok(native);
    const unit = { query: "memberTypeOf", key: ["checked-type-anchor", definition] };
    const neutral = receiver.description.recipe.member(unit, { access: "read", read: definition }, "read");
    assert.equal(neutral.kind, "ok");
    assert.equal(neutral.value.access, "read");
    assert.notEqual(neutral.value.read, null);
    const closed = fixture.types.substitute(types, [neutral.value.read], {
      classBindings: receiver.description.group.slots[0].parameters.map(parameter => ({
        kind: "bound", parameter, type: receiver.element,
      })), selfBindings: [], capturedBindings: [], methodBindings: [],
    }, typeExpansion, typeWork);
    assert.equal(closed.kind, "complete");
    const callable = form(closed.value[0]);
    assert.equal(callable.kind, "callable");
    assert.equal(callable.calls.length, 1);
    const signature = signatureOf(callable.calls[0]);
    if (node.kind === "MethodSignature") {
      assert.equal(checker.getSignatureDeclaration(native) === original, true);
      assert.equal(signature.declaration, definition);
    }
    return { signature, native };
  };
  return { checker, typeShape, application, method };
}
