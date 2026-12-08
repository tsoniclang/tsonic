import type { LibraryModuleModel } from "../libraries/contract.js";
import type { TypePublicationStop, TypePublicationWork } from "../ir-types/contract.js";
import { admitTypePublicationStep } from "../ir-types/index.js";

export function providerInstanceFields(model: LibraryModuleModel, work: TypePublicationWork):
  ReadonlyMap<string, ReadonlySet<string>> | TypePublicationStop {
  const setup = admitTypePublicationStep(work, 1, 1);
  if (setup !== null) return setup;
  const exports = new Map<string, Set<string>>();
  for (let index = 0; index < model.exports.length; index += 1) {
    const read = admitTypePublicationStep(work);
    if (read !== null) return read;
    const declaration = model.exports[index];
    if (declaration === undefined || declaration.kind !== "class") continue;
    let fields: Set<string> | null = null;
    for (let position = 0; position < declaration.members.length; position += 1) {
      const read = admitTypePublicationStep(work);
      if (read !== null) return read;
      const member = declaration.members[position];
      if (member?.kind !== "field" || member.static) continue;
      const retained = admitTypePublicationStep(work, member.id.length + (fields === null ? 1 + declaration.id.length : 0),
        fields === null ? 3 : 1);
      if (retained !== null) return retained;
      if (fields === null) {
        fields = new Set();
        exports.set(declaration.id, fields);
      }
      fields.add(member.id);
    }
  }
  return exports;
}
