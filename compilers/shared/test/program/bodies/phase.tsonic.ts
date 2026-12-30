import {
    type Phase,
    Enter,
    SelectPlace,
    Observe,
    Check,
    Convert,
    Acquire,
    Activate,
    Handoff,
    Invoke,
    Install,
    Test,
    Request,
    Deliver,
    Suspend,
    Resume,
    Close,
    Leave,
    Complete,
    ProofOnly,
} from "../../../src/core/bodies/structure.js";
import { Error, is } from "../../../src/platform/core.js";

export function installPhase(): Phase {
    return new Install();
}

export function phaseName(phase: Phase): string {
    if (is<Enter>(phase)) {
        return "Enter";
    }
    if (is<SelectPlace>(phase)) {
        return "SelectPlace";
    }
    if (is<Observe>(phase)) {
        return "Observe";
    }
    if (is<Check>(phase)) {
        return "Check";
    }
    if (is<Convert>(phase)) {
        return "Convert";
    }
    if (is<Acquire>(phase)) {
        return "Acquire";
    }
    if (is<Activate>(phase)) {
        return "Activate";
    }
    if (is<Handoff>(phase)) {
        return "Handoff";
    }
    if (is<Invoke>(phase)) {
        return "Invoke";
    }
    if (is<Install>(phase)) {
        return "Install";
    }
    if (is<Test>(phase)) {
        return "Test";
    }
    if (is<Request>(phase)) {
        return "Request";
    }
    if (is<Deliver>(phase)) {
        return "Deliver";
    }
    if (is<Suspend>(phase)) {
        return "Suspend";
    }
    if (is<Resume>(phase)) {
        return "Resume";
    }
    if (is<Close>(phase)) {
        return "Close";
    }
    if (is<Leave>(phase)) {
        return "Leave";
    }
    if (is<Complete>(phase)) {
        return "Complete";
    }
    if (is<ProofOnly>(phase)) {
        return "ProofOnly";
    }
    throw new Error("Unknown phase");
}
