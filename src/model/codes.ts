import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";

class DiagnosticCode implements ImplicitlyCopyable {
    readonly rank: uint32;

    constructor(rank: uint32) { this.rank = rank; }
}

class LinkCode implements ImplicitlyCopyable {
    readonly link: DiagnosticCode;

    constructor(rank: uint32) { this.link = new DiagnosticCode(rank); }
}

class ReleaseCode implements ImplicitlyCopyable {
    readonly release: DiagnosticCode;

    constructor(rank: uint32) { this.release = new DiagnosticCode(rank); }
}

class SuspensionCode implements ImplicitlyCopyable {
    readonly suspension: DiagnosticCode;

    constructor(rank: uint32) { this.suspension = new DiagnosticCode(rank); }
}

class ResourceCode implements ImplicitlyCopyable {
    readonly resource: DiagnosticCode;

    constructor(rank: uint32) { this.resource = new DiagnosticCode(rank); }
}

class ExternalCode implements ImplicitlyCopyable {
    readonly external: DiagnosticCode;

    constructor(rank: uint32) { this.external = new DiagnosticCode(rank); }
}

class ConstantCode implements ImplicitlyCopyable {
    readonly constant: DiagnosticCode;

    constructor(rank: uint32) { this.constant = new DiagnosticCode(rank); }
}

class SimpleCode implements ImplicitlyCopyable {
    readonly simple: DiagnosticCode;

    constructor(rank: uint32) { this.simple = new DiagnosticCode(rank); }
}

class OperatorCode implements ImplicitlyCopyable {
    readonly operator: DiagnosticCode;

    constructor(rank: uint32) { this.operator = new DiagnosticCode(rank); }
}

class CapabilityCode implements ImplicitlyCopyable {
    readonly capability: DiagnosticCode;

    constructor(rank: uint32) { this.capability = new DiagnosticCode(rank); }
}

class AccessCode implements ImplicitlyCopyable {
    readonly access: DiagnosticCode;

    constructor(rank: uint32) { this.access = new DiagnosticCode(rank); }
}

class LocalCode implements ImplicitlyCopyable {
    readonly local: DiagnosticCode;

    constructor(rank: uint32) { this.local = new DiagnosticCode(rank); }
}

class MemberCode implements ImplicitlyCopyable {
    readonly member: DiagnosticCode;

    constructor(rank: uint32) { this.member = new DiagnosticCode(rank); }
}

class BoundCode implements ImplicitlyCopyable {
    readonly bound: DiagnosticCode;

    constructor(rank: uint32) { this.bound = new DiagnosticCode(rank); }
}

class MismatchCode implements ImplicitlyCopyable {
    readonly mismatch: DiagnosticCode;

    constructor(rank: uint32) { this.mismatch = new DiagnosticCode(rank); }
}

class LexicalCode implements ImplicitlyCopyable {
    readonly lexical: SimpleCode;

    constructor(rank: uint32) { this.lexical = new SimpleCode(rank); }
}

class EvaluationFailureCode implements ImplicitlyCopyable {
    readonly evaluationFailure: ConstantCode;

    constructor(rank: uint32) { this.evaluationFailure = new ConstantCode(rank); }
}

export type { LexicalCode, LinkCode, EvaluationFailureCode, ReleaseCode, SuspensionCode, ResourceCode, ExternalCode,
    ConstantCode, SimpleCode, OperatorCode, CapabilityCode, AccessCode, LocalCode, MemberCode, BoundCode,
    MismatchCode, DiagnosticCode };

export const issueSYN01 = new LexicalCode(0);
export const issueSYN02 = new LexicalCode(1);
export const issueSYN03 = new DiagnosticCode(2);
export const issueSYN04 = new DiagnosticCode(3);
export const issueSYN05 = new DiagnosticCode(4);
export const issueSYN06 = new DiagnosticCode(5);
export const issueSYN07 = new LexicalCode(6);
export const issueSYN08 = new LexicalCode(7);
export const issueSYN09 = new LexicalCode(8);
export const issueSYN10 = new LexicalCode(9);
export const issueSYN11 = new LexicalCode(124);
export const issueSYN12 = new SimpleCode(125);
export const issueBIND01 = new DiagnosticCode(10);
export const issueBIND02 = new DiagnosticCode(11);
export const issueBIND03 = new DiagnosticCode(12);
export const issueBIND04 = new DiagnosticCode(13);
export const issueSIG01 = new SimpleCode(14);
export const issueSIG02 = new SimpleCode(15);
export const issueSIG03 = new DiagnosticCode(16);
export const issueSIG04 = new DiagnosticCode(17);
export const issueENTRY01 = new SimpleCode(18);
export const issueENTRY02 = new DiagnosticCode(19);
export const issueENTRY03 = new SimpleCode(20);
export const issueENTRY04 = new DiagnosticCode(21);
export const issueENTRY05 = new SimpleCode(22);
export const issueBODY01 = new DiagnosticCode(23);
export const issueBODY02 = new MismatchCode(24);
export const issueBODY03 = new MismatchCode(25);
export const issueBODY04 = new MismatchCode(26);
export const issueBODY05 = new DiagnosticCode(27);
export const issueLINK01 = new LinkCode(28);
export const issueLINK02 = new LinkCode(29);
export const issueLINK03 = new LinkCode(30);
export const issueLINK04 = new LinkCode(31);
export const issueLINK05 = new LinkCode(32);
export const issueLINK06 = new LinkCode(33);
export const issueCALL01 = new MismatchCode(34);
export const issueCALL02 = new DiagnosticCode(35);
export const issueCALL03 = new MismatchCode(36);
export const issueCALL04 = new DiagnosticCode(37);
export const issueNUM01 = new MismatchCode(38);
export const issueNUM02 = new MismatchCode(39);
export const issueNUM03 = new SimpleCode(40);
export const issueNUM04 = new BoundCode(41);
export const issueBIND05 = new DiagnosticCode(42);
export const issueCALL05 = new DiagnosticCode(43);
export const issueSIG05 = new SimpleCode(44);
export const issueSIG06 = new MemberCode(45);
export const issueFIELD01 = new MemberCode(46);
export const issueFIELD02 = new MemberCode(47);
export const issueFIELD03 = new MemberCode(48);
export const issueFIELD04 = new MemberCode(49);
export const issueFIELD05 = new MemberCode(50);
export const issueFIELD06 = new MemberCode(51);
export const issueSIG07 = new MemberCode(52);
export const issueLOCAL01 = new LocalCode(53);
export const issueLOCAL02 = new LocalCode(54);
export const issueLOCAL03 = new LocalCode(55);
export const issueSIG08 = new SimpleCode(56);
export const issueACCESS01 = new AccessCode(57);
export const issueACCESS02 = new AccessCode(58);
export const issueACCESS03 = new AccessCode(59);
export const issueCAP01 = new CapabilityCode(60);
export const issueCAP02 = new CapabilityCode(61);
export const issueCAP03 = new CapabilityCode(62);
export const issueCAP04 = new CapabilityCode(63);
export const issueSIG09 = new SimpleCode(64);
export const issueIMPL01 = new MemberCode(65);
export const issueIMPL02 = new MemberCode(66);
export const issueKIND01 = new DiagnosticCode(67);
export const issueKIND02 = new DiagnosticCode(68);
export const issueOP01 = new OperatorCode(69);
export const issueOP02 = new OperatorCode(70);
export const issueOP03 = new OperatorCode(71);
export const issueSIG10 = new SimpleCode(72);
export const issueBOUND01 = new MemberCode(73);
export const issueCALL06 = new MemberCode(74);
export const issueLOOP01 = new SimpleCode(75);
export const issueLOOP02 = new DiagnosticCode(76);
export const issueCONST01 = new ConstantCode(77);
export const issueCONST02 = new EvaluationFailureCode(78);
export const issueCONST03 = new EvaluationFailureCode(79);
export const issueCONST04 = new ConstantCode(80);
export const issueKIND03 = new DiagnosticCode(81);
export const issueMOVE01 = new AccessCode(82);
export const issueMOVE02 = new AccessCode(83);
export const issueINDEX01 = new BoundCode(84);
export const issueINDEX02 = new MismatchCode(85);
export const issueARROW01 = new SimpleCode(86);
export const issueARROW02 = new AccessCode(87);
export const issueORIGIN01 = new AccessCode(88);
export const issueORIGIN02 = new AccessCode(89);
export const issueLOAN01 = new AccessCode(90);
export const issueLOAN02 = new AccessCode(91);
export const issueEXTERNAL01 = new ExternalCode(92);
export const issueEXTERNAL02 = new ExternalCode(93);
export const issueUNSAFE01 = new ExternalCode(94);
export const issueUNSAFE02 = new ExternalCode(95);
export const issueUNSAFE03 = new ExternalCode(96);
export const issueRESOURCE01 = new ResourceCode(97);
export const issueLOCK01 = new ResourceCode(98);
export const issueLOCK02 = new ResourceCode(99);
export const issueDROP01 = new ReleaseCode(100);
export const issueDROP02 = new ReleaseCode(101);
export const issueDROP03 = new ReleaseCode(102);
export const issueFINISH01 = new ReleaseCode(103);
export const issueFINISH02 = new ReleaseCode(104);
export const issueFINISH03 = new ReleaseCode(105);
export const issueCLOSE01 = new ReleaseCode(106);
export const issueSUSPEND01 = new SuspensionCode(120);
export const issueSUSPEND02 = new SuspensionCode(121);
export const issueSUSPEND03 = new SuspensionCode(122);
export const issueSEND01 = new SuspensionCode(123);
