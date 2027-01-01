import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { owned, ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";

// A field of a source, and the field of the record that it becomes, if it is taken.
export class SourceField implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly place: uint32 | null;
    readonly to: TypeId;

    constructor(type: TypeId, place: uint32 | null, to: TypeId) {
        this.type = type;
        this.place = place;
        this.to = to;
    }
}

// What a use can do with the place.
export class Rights implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly content: PassingMode;
    readonly writable: boolean;
    readonly movable: boolean;

    constructor(site: NodeId, content: PassingMode, writable: boolean, movable: boolean) {
        this.site = site;
        this.content = content;
        this.writable = writable;
        this.movable = movable;
    }

    project(site: NodeId, content: PassingMode, frozen: boolean): Rights {
        const writable = this.writable && !frozen && !content.read();
        return new Rights(site, content, writable, writable && this.movable && content.owned());
    }
}

// A member of a union that has a shared field. The position is null if only an instance knows it.
export class SharedMember implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly position: uint32 | null;

    constructor(type: TypeId, position: uint32 | null) {
        this.type = type;
        this.position = position;
    }
}

// The name of a field that all members have which are left at the place, and its rows among the members.
export class SharedName implements ImplicitlyCopyable {
    readonly text: string;
    readonly first: uint32;
    readonly count: uint32;

    constructor(text: owned<string>, first: uint32, count: uint32) {
        this.text = text;
        this.first = first;
        this.count = count;
    }
}

// The field of a class or a record. A record declares nothing, so its field has no declaration.
export class FieldAt implements ImplicitlyCopyable {
    readonly declaration: DeclarationId | null;
    readonly position: uint32;
    // The number of its name in the places of the body. All fields with this name at one place are one storage.
    readonly name: uint32;

    constructor(declaration: DeclarationId | null, position: uint32, name: uint32) {
        this.declaration = declaration;
        this.position = position;
        this.name = name;
    }
}
