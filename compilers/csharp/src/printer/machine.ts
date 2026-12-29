// LLD 11. All actuals and the result place are prepared by the ordinary
// call path. This printer never evaluates an address or an input twice.
import {
    type MachineTarget,
    validMachineShape,
    Storage,
    Allocate,
    Capacity,
    Put,
    Read,
    Edit,
    Take,
    End,
    Transfer,
    Slide,
    Interior,
    Enclose,
    Open,
    Atomic,
    ListAction,
    SliceAction,
    ScalarUnit,
    CharCode,
    Code8,
    Code16,
    ErrorAction,
    NativeError,
} from "@core/operations/machine";
import { type Carrier, Block, UnsafeCell } from "@types/rows/carrier";
import type { TypeId } from "@types/rows/type-rows";
import { carrierType, type Element } from "../layout/carrier.js";
import { wordCall } from "./word.js";
import { Indexed, listAction, sliceAction } from "./indexed.js";

const runtime = "global::Tsonic.Runtime.";

export class MachineSite {
    readonly type: TypeId;
    readonly number: uint32;
    readonly element: Element;
    readonly carrier: Carrier | null;
    readonly instrument: boolean;
    kept: boolean;
    end: string;
    project: string;
    indexed: Indexed;

    constructor(type: TypeId, number: uint32, element: Element, carrier: Carrier | null, instrument: boolean) {
        this.type = type;
        this.number = number;
        this.element = element;
        this.carrier = carrier;
        this.instrument = instrument;
        this.kept = false;
        this.end = "";
        this.project = "";
        this.indexed = new Indexed();
    }

    owner(): string {
        const row = this.carrier;
        if (row === null) {
            throw new Error("Missing carrier");
        }
        return carrierType(row, this.element);
    }
}

function storage(row: Storage, site: MachineSite, args: string[]): string {
    const action = row.action;
    const block = args[0];
    if (is<Allocate>(action)) {
        return "new " + site.owner() + "(" + block + ", " + (site.instrument ? "true" : "false") + ")";
    }
    if (is<Capacity>(action)) {
        return block + ".Count()";
    }
    if (is<Put>(action)) {
        return block + ".Put(" + args[1] + ", " + args[2] + ")";
    }
    if (is<Read>(action) || is<Edit>(action)) {
        if (site.kept) {
            return (
                runtime +
                "Loan.Index<" +
                site.owner() +
                ", " +
                site.element.spelling +
                ">(" +
                block +
                ", " +
                args[1] +
                ", static (b, i) => ref b.Element(i))"
            );
        }
        return "ref " + block + ".Element(" + args[1] + ")";
    }
    if (is<End>(action) && !site.end.isEmpty) {
        return block + ".End(" + args[1] + ", " + site.end + ")";
    }
    if (is<Take>(action) || is<End>(action)) {
        return block + ".Take(" + args[1] + ")";
    }
    if (is<Transfer>(action)) {
        return block + ".Transfer(" + args[1] + ", " + args[2] + ", " + args[3] + ", " + args[4] + ")";
    }
    if (is<Slide>(action)) {
        return block + ".Slide(" + args[1] + ", " + args[2] + ", " + args[3] + ")";
    }
    return block + ".Free()";
}

function interior(row: Interior, site: MachineSite, value: string): string {
    if (is<Enclose>(row.action)) {
        return "new " + site.owner() + "(" + value + ")";
    }
    if (is<Open>(row.action)) {
        return runtime + "Place.Exchange(ref " + value + ".Value, default!)";
    }
    if (site.kept) {
        return (
            runtime +
            "Loan.Field<" +
            site.owner() +
            ", " +
            site.element.spelling +
            ">(" +
            value +
            ", static cell => ref cell.Value.Value)"
        );
    }
    return "ref " + value + ".Value";
}

// The implicit cell end detaches its element exactly as Open would.
// Silent ends of cells and blocks require no generated cleanup.
export function carrierEnd(site: MachineSite, receiver: string): string {
    const carrier = site.carrier;
    if (carrier === null) {
        throw new Error("Expected a closed carrier end");
    }
    if (is<Block>(carrier.kind)) {
        return site.instrument ? receiver + ".Free()" : "";
    }
    if (!is<UnsafeCell>(carrier.kind) || site.end.isEmpty) {
        return "";
    }
    return receiver + ".Retire(" + site.end + ")";
}

export function unitCall(target: MachineTarget, value: string, site: string): string {
    const row = target.operation;
    if (is<ErrorAction>(row)) {
        if (is<NativeError>(row.action)) {
            return runtime + "ErrorValue.Import(" + value + ", " + site + ")";
        }
        return runtime + "ErrorValue.Create(" + value + ")";
    }
    if (!is<ScalarUnit>(row)) {
        throw new Error("Expected a scalar or error operation");
    }
    if (is<CharCode>(row.action)) {
        return value;
    }
    const method = is<Code8>(row.action) ? "Code8" : is<Code16>(row.action) ? "Code16" : "FromCode";
    return runtime + "Scalar." + method + "(" + value + ", " + site + ")";
}

export function machineCall(target: MachineTarget, site: MachineSite, args: string[]): string {
    if (!target.type.same(site.type) || !validMachineShape(target, site.carrier, args.count)) {
        throw new Error("Invalid closed machine call");
    }
    const row = target.operation;
    const at = `${site.number}U`;
    if (is<Storage>(row)) {
        return storage(row, site, args);
    }
    if (is<Interior>(row)) {
        return interior(row, site, args[0]);
    }
    if (is<Atomic>(row)) {
        return wordCall(row, site.owner(), site.element, args);
    }
    if (is<ListAction>(row)) {
        return listAction(row, site.indexed, args, at);
    }
    if (is<SliceAction>(row)) {
        return sliceAction(row, site.indexed, args, at);
    }
    if (is<ScalarUnit | ErrorAction>(row)) {
        return unitCall(target, args[0], at);
    }
    const old = runtime + "Place.Exchange(ref " + args[0] + ", " + args[1] + ")";
    const view = target.view;
    if (view === null || view.same(target.type)) {
        return old;
    }
    if (site.project.isEmpty) {
        throw new Error("Missing narrowed result projection");
    }
    return site.project + "(" + old + ")";
}
