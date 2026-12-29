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

export function hosts(unreached: boolean): uint32 {
    let selected = new SelectedKernels();
    selected.includeHost(20, 3, 7);
    selected.includeHost(27, 4, 7);
    selected.includeHost(13, 3, 7);
    selected.includeHost(13, 3, 7);
    selected.includeHost(15, 4, 7);
    if (unreached) {
        return selected.hostNumber(3);
    }
    if (
        selected.hosts.count() !== 4 ||
        selected.additionalHosts() !== 2 ||
        selected.hostNumber(20) !== 3 ||
        selected.hostNumber(27) !== 4 ||
        selected.hostNumber(13) !== 7 ||
        selected.hostNumber(15) !== 8 ||
        (selected.hostInstance(7) ?? 0) !== 13 ||
        (selected.hostInstance(4) ?? 0) !== 27 ||
        selected.hostInstance(2) !== null ||
        selected.includesHost(3)
    ) {
        return 0;
    }
    return selected.hostNumber(15);
}
