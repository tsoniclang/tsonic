import { design } from "../../../design.js";
import type { Block } from "@core/storage/block";
import type { Verified } from "@core/bodies/verified";
import type { InstanceId } from "@core/storage/key";
import type { Origin } from "@core/storage/origin";
import type { Program } from "@program/rows/program";
import { type uint32 } from "@platform/core";
import type { BodyList } from "@program/rows/body-list";

export function alternative(code: Verified, block: Block): uint32 {
    design();
}

export function tooDeep(program: Program, bodies: BodyList, instance: InstanceId): Origin | null {
    design();
}
