import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";
import type { SourceCode } from "../platform/vocabulary.js";

// Priority is the public tie-breaker for findings with the same primary span.
// It is independent of spelling and never decides which data a finding carries.
class DiagnosticCode implements ImplicitlyCopyable {
    readonly name: SourceCode;
    readonly priority: uint32;

    constructor(name: SourceCode, priority: uint32) {
        this.name = name;
        this.priority = priority;
    }
}

class Issue<Family> implements ImplicitlyCopyable {
    readonly code: DiagnosticCode;

    constructor(name: SourceCode, priority: uint32) {
        this.code = new DiagnosticCode(name, priority);
    }
}

class Link {}
class Release {}
class Suspension {}
class Resource {}
class External {}
class Constant {}
class Simple {}
class Operator {}
class Capability {}
class Access {}
class Local {}
class Member {}
class Bound {}
class Mismatch {}

type LinkCode = Issue<Link>;
type ReleaseCode = Issue<Release>;
type SuspensionCode = Issue<Suspension>;
type ResourceCode = Issue<Resource>;
type ExternalCode = Issue<External>;
type ConstantCode = Issue<Constant>;
type SimpleCode = Issue<Simple>;
type OperatorCode = Issue<Operator>;
type CapabilityCode = Issue<Capability>;
type AccessCode = Issue<Access>;
type LocalCode = Issue<Local>;
type MemberCode = Issue<Member>;
type BoundCode = Issue<Bound>;
type MismatchCode = Issue<Mismatch>;

class LexicalCode implements ImplicitlyCopyable {
    readonly lexical: SimpleCode;

    constructor(name: SourceCode, priority: uint32) {
        this.lexical = new Issue<Simple>(name, priority);
    }
}

class EvaluationFailureCode implements ImplicitlyCopyable {
    readonly evaluationFailure: ConstantCode;

    constructor(name: SourceCode, priority: uint32) {
        this.evaluationFailure = new Issue<Constant>(name, priority);
    }
}

export type { LexicalCode, LinkCode, EvaluationFailureCode, ReleaseCode, SuspensionCode, ResourceCode, ExternalCode,
    ConstantCode, SimpleCode, OperatorCode, CapabilityCode, AccessCode, LocalCode, MemberCode, BoundCode,
    MismatchCode, DiagnosticCode };

export const issueSYN01 = new LexicalCode("SYN01", 0);
export const issueSYN02 = new LexicalCode("SYN02", 1);
export const issueSYN03 = new DiagnosticCode("SYN03", 2);
export const issueSYN04 = new DiagnosticCode("SYN04", 3);
export const issueSYN05 = new DiagnosticCode("SYN05", 4);
export const issueSYN06 = new DiagnosticCode("SYN06", 5);
export const issueSYN07 = new LexicalCode("SYN07", 6);
export const issueSYN08 = new LexicalCode("SYN08", 7);
export const issueSYN09 = new LexicalCode("SYN09", 8);
export const issueSYN10 = new LexicalCode("SYN10", 9);
export const issueSYN11 = new LexicalCode("SYN11", 124);
export const issueSYN12 = new Issue<Simple>("SYN12", 125);
export const issueBIND01 = new DiagnosticCode("BIND01", 10);
export const issueBIND02 = new DiagnosticCode("BIND02", 11);
export const issueBIND03 = new DiagnosticCode("BIND03", 12);
export const issueBIND04 = new DiagnosticCode("BIND04", 13);
export const issueSIG01 = new Issue<Simple>("SIG01", 14);
export const issueSIG02 = new Issue<Simple>("SIG02", 15);
export const issueSIG03 = new DiagnosticCode("SIG03", 16);
export const issueSIG04 = new DiagnosticCode("SIG04", 17);
export const issueENTRY01 = new Issue<Simple>("ENTRY01", 18);
export const issueENTRY02 = new DiagnosticCode("ENTRY02", 19);
export const issueENTRY03 = new Issue<Simple>("ENTRY03", 20);
export const issueENTRY04 = new DiagnosticCode("ENTRY04", 21);
export const issueENTRY05 = new Issue<Simple>("ENTRY05", 22);
export const issueBODY01 = new DiagnosticCode("BODY01", 23);
export const issueBODY02 = new Issue<Mismatch>("BODY02", 24);
export const issueBODY03 = new Issue<Mismatch>("BODY03", 25);
export const issueBODY04 = new Issue<Mismatch>("BODY04", 26);
export const issueBODY05 = new DiagnosticCode("BODY05", 27);
export const issueLINK01 = new Issue<Link>("LINK01", 28);
export const issueLINK02 = new Issue<Link>("LINK02", 29);
export const issueLINK03 = new Issue<Link>("LINK03", 30);
export const issueLINK04 = new Issue<Link>("LINK04", 31);
export const issueLINK05 = new Issue<Link>("LINK05", 32);
export const issueLINK06 = new Issue<Link>("LINK06", 33);
export const issueCALL01 = new Issue<Mismatch>("CALL01", 34);
export const issueCALL02 = new DiagnosticCode("CALL02", 35);
export const issueCALL03 = new Issue<Mismatch>("CALL03", 36);
export const issueCALL04 = new DiagnosticCode("CALL04", 37);
export const issueNUM01 = new Issue<Mismatch>("NUM01", 38);
export const issueNUM02 = new Issue<Mismatch>("NUM02", 39);
export const issueNUM03 = new Issue<Simple>("NUM03", 40);
export const issueNUM04 = new Issue<Bound>("NUM04", 41);
export const issueBIND05 = new DiagnosticCode("BIND05", 42);
export const issueCALL05 = new DiagnosticCode("CALL05", 43);
export const issueSIG05 = new Issue<Simple>("SIG05", 44);
export const issueSIG06 = new Issue<Member>("SIG06", 45);
export const issueFIELD01 = new Issue<Member>("FIELD01", 46);
export const issueFIELD02 = new Issue<Member>("FIELD02", 47);
export const issueFIELD03 = new Issue<Member>("FIELD03", 48);
export const issueFIELD04 = new Issue<Member>("FIELD04", 49);
export const issueFIELD05 = new Issue<Member>("FIELD05", 50);
export const issueFIELD06 = new Issue<Member>("FIELD06", 51);
export const issueSIG07 = new Issue<Member>("SIG07", 52);
export const issueLOCAL01 = new Issue<Local>("LOCAL01", 53);
export const issueLOCAL02 = new Issue<Local>("LOCAL02", 54);
export const issueLOCAL03 = new Issue<Local>("LOCAL03", 55);
export const issueSIG08 = new Issue<Simple>("SIG08", 56);
export const issueACCESS01 = new Issue<Access>("ACCESS01", 57);
export const issueACCESS02 = new Issue<Access>("ACCESS02", 58);
export const issueACCESS03 = new Issue<Access>("ACCESS03", 59);
export const issueCAP01 = new Issue<Capability>("CAP01", 60);
export const issueCAP02 = new Issue<Capability>("CAP02", 61);
export const issueCAP03 = new Issue<Capability>("CAP03", 62);
export const issueCAP04 = new Issue<Capability>("CAP04", 63);
export const issueSIG09 = new Issue<Simple>("SIG09", 64);
export const issueIMPL01 = new Issue<Member>("IMPL01", 65);
export const issueIMPL02 = new Issue<Member>("IMPL02", 66);
export const issueKIND01 = new DiagnosticCode("KIND01", 67);
export const issueKIND02 = new DiagnosticCode("KIND02", 68);
export const issueOP01 = new Issue<Operator>("OP01", 69);
export const issueOP02 = new Issue<Operator>("OP02", 70);
export const issueOP03 = new Issue<Operator>("OP03", 71);
export const issueSIG10 = new Issue<Simple>("SIG10", 72);
export const issueBOUND01 = new Issue<Member>("BOUND01", 73);
export const issueCALL06 = new Issue<Member>("CALL06", 74);
export const issueLOOP01 = new Issue<Simple>("LOOP01", 75);
export const issueLOOP02 = new DiagnosticCode("LOOP02", 76);
export const issueCONST01 = new Issue<Constant>("CONST01", 77);
export const issueCONST02 = new EvaluationFailureCode("CONST02", 78);
export const issueCONST03 = new EvaluationFailureCode("CONST03", 79);
export const issueCONST04 = new Issue<Constant>("CONST04", 80);
export const issueKIND03 = new DiagnosticCode("KIND03", 81);
export const issueMOVE01 = new Issue<Access>("MOVE01", 82);
export const issueMOVE02 = new Issue<Access>("MOVE02", 83);
export const issueINDEX01 = new Issue<Bound>("INDEX01", 84);
export const issueINDEX02 = new Issue<Mismatch>("INDEX02", 85);
export const issueARROW01 = new Issue<Simple>("ARROW01", 86);
export const issueARROW02 = new Issue<Access>("ARROW02", 87);
export const issueORIGIN01 = new Issue<Access>("ORIGIN01", 88);
export const issueORIGIN02 = new Issue<Access>("ORIGIN02", 89);
export const issueLOAN01 = new Issue<Access>("LOAN01", 90);
export const issueLOAN02 = new Issue<Access>("LOAN02", 91);
export const issueEXTERNAL01 = new Issue<External>("EXTERNAL01", 92);
export const issueEXTERNAL02 = new Issue<External>("EXTERNAL02", 93);
export const issueUNSAFE01 = new Issue<External>("UNSAFE01", 94);
export const issueUNSAFE02 = new Issue<External>("UNSAFE02", 95);
export const issueUNSAFE03 = new Issue<External>("UNSAFE03", 96);
export const issueRESOURCE01 = new Issue<Resource>("RESOURCE01", 97);
export const issueLOCK01 = new Issue<Resource>("LOCK01", 98);
export const issueLOCK02 = new Issue<Resource>("LOCK02", 99);
export const issueDROP01 = new Issue<Release>("DROP01", 100);
export const issueDROP02 = new Issue<Release>("DROP02", 101);
export const issueDROP03 = new Issue<Release>("DROP03", 102);
export const issueFINISH01 = new Issue<Release>("FINISH01", 103);
export const issueFINISH02 = new Issue<Release>("FINISH02", 104);
export const issueFINISH03 = new Issue<Release>("FINISH03", 105);
export const issueCLOSE01 = new Issue<Release>("CLOSE01", 106);
export const issueSUSPEND01 = new Issue<Suspension>("SUSPEND01", 120);
export const issueSUSPEND02 = new Issue<Suspension>("SUSPEND02", 121);
export const issueSUSPEND03 = new Issue<Suspension>("SUSPEND03", 122);
export const issueSEND01 = new Issue<Suspension>("SEND01", 123);
