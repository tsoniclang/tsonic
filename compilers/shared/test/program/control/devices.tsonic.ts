import { SelectedKernels } from "../../../src/program/targets/selection/demand.js";
import type { uint32 } from "../../../src/platform/core.js";

// Positions refer to kernel instances. Multiple instances may use the
// same proof code while carrying different selected function arguments.
export function devices(unreached: boolean): uint32 {
    let selection = new SelectedKernels();
    selection.includeDevice(13);
    selection.includeDevice(2);
    selection.includeDevice(13);
    selection.includeDevice(7);
    if (unreached) {
        return selection.deviceNumber(6);
    }
    if (selection.devices.count() !== 3 || selection.deviceNumber(13) !== 0 || selection.deviceNumber(2) !== 1) {
        return 0;
    }
    return selection.devices.at(selection.deviceNumber(7)).position;
}
