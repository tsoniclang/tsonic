/** [lld]
 * Data and work: Unique codes, ordering priority and required payload
 * Excludes: allocating a finding
 */

import {
    Code,
    DiagnosticCode,
    type Decorator,
    type Difference,
    type ExpectedName,
    type FaultReport,
    type Missing,
    type Reference,
    type Unavailable,
    type Unsupported,
    type Wanted,
} from "./detail.js";

export const issueSYN01 = new DiagnosticCode("SYN01", 0);
export const issueSYN02 = new DiagnosticCode("SYN02", 1);
export const issueSYN03 = new Code<Difference>("SYN03", 2);
export const issueSYN04 = new Code<Wanted>("SYN04", 3);
export const issueSYN05 = new Code<ExpectedName>("SYN05", 4);
export const issueSYN06 = new Code<Unsupported>("SYN06", 5);
export const issueSYN07 = new DiagnosticCode("SYN07", 6);
export const issueSYN08 = new DiagnosticCode("SYN08", 7);
export const issueSYN09 = new DiagnosticCode("SYN09", 8);
export const issueSYN10 = new DiagnosticCode("SYN10", 9);
export const issueSYN11 = new DiagnosticCode("SYN11", 124);
export const issueSYN12 = new DiagnosticCode("SYN12", 125);
export const issueSYN13 = new DiagnosticCode("SYN13", 136);
export const issueSYN14 = new DiagnosticCode("SYN14", 184);
export const issueREG01 = new Code<Unavailable>("REG01", 137);
export const issueREG02 = new Code<Unavailable>("REG02", 138);
export const issueBIND01 = new DiagnosticCode("BIND01", 10);
export const issueBIND02 = new Code<Reference>("BIND02", 11);
export const issueBIND03 = new DiagnosticCode("BIND03", 12);
export const issueBIND04 = new Code<Reference>("BIND04", 13);
export const issueSIG01 = new DiagnosticCode("SIG01", 14);
export const issueSIG02 = new DiagnosticCode("SIG02", 15);
export const issueSIG03 = new Code<Difference>("SIG03", 16);
export const issueSIG04 = new Code<Difference>("SIG04", 17);
export const issueENTRY01 = new DiagnosticCode("ENTRY01", 18);
export const issueENTRY02 = new Code<Difference>("ENTRY02", 19);
export const issueENTRY03 = new DiagnosticCode("ENTRY03", 20);
export const issueENTRY04 = new DiagnosticCode("ENTRY04", 21);
export const issueENTRY05 = new DiagnosticCode("ENTRY05", 22);
export const issueBODY01 = new Code<Difference>("BODY01", 23);
export const issueBODY02 = new Code<Difference>("BODY02", 24);
export const issueBODY03 = new Code<Difference>("BODY03", 25);
export const issueBODY04 = new Code<Difference>("BODY04", 26);
export const issueBODY05 = new Code<Wanted>("BODY05", 27);
export const issueLINK01 = new Code<Reference>("LINK01", 28);
export const issueLINK02 = new Code<Unavailable>("LINK02", 29);
export const issueLINK03 = new Code<Reference>("LINK03", 30);
export const issueLINK04 = new Code<Reference>("LINK04", 31);
export const issueLINK05 = new Code<Reference>("LINK05", 32);
export const issueLINK06 = new Code<Reference>("LINK06", 33);
export const issueLINK07 = new Code<Unavailable>("LINK07", 126);
export const issueLINK08 = new Code<Reference>("LINK08", 127);
export const issueLINK09 = new Code<Reference>("LINK09", 128);
export const issueLINK10 = new Code<Unavailable>("LINK10", 129);
export const issueLINK11 = new Code<Reference>("LINK11", 173);
export const issueCALL01 = new Code<Difference>("CALL01", 34);
export const issueCALL02 = new Code<Difference>("CALL02", 35);
export const issueCALL03 = new Code<Difference>("CALL03", 36);
export const issueCALL04 = new DiagnosticCode("CALL04", 37);
export const issueNUM01 = new Code<Difference>("NUM01", 38);
export const issueNUM02 = new Code<Difference>("NUM02", 39);
export const issueNUM04 = new Code<Difference>("NUM04", 41);
export const issueBIND05 = new Code<Decorator>("BIND05", 42);
export const issueCALL05 = new Code<ExpectedName>("CALL05", 43);
export const issueSIG05 = new DiagnosticCode("SIG05", 44);
export const issueSIG06 = new DiagnosticCode("SIG06", 45);
export const issueFIELD01 = new DiagnosticCode("FIELD01", 46);
export const issueFIELD02 = new DiagnosticCode("FIELD02", 47);
export const issueFIELD03 = new DiagnosticCode("FIELD03", 48);
export const issueFIELD04 = new Code<Missing>("FIELD04", 49);
export const issueFIELD05 = new DiagnosticCode("FIELD05", 50);
export const issueFIELD06 = new DiagnosticCode("FIELD06", 51);
export const issueFIELD07 = new DiagnosticCode("FIELD07", 174);
export const issueSIG07 = new DiagnosticCode("SIG07", 52);
export const issueLOCAL01 = new DiagnosticCode("LOCAL01", 53);
export const issueLOCAL02 = new DiagnosticCode("LOCAL02", 54);
export const issueLOCAL03 = new DiagnosticCode("LOCAL03", 55);
export const issueSIG08 = new DiagnosticCode("SIG08", 56);
export const issueACCESS01 = new DiagnosticCode("ACCESS01", 57);
export const issueACCESS02 = new DiagnosticCode("ACCESS02", 58);
export const issueACCESS03 = new DiagnosticCode("ACCESS03", 59);
export const issueCAP01 = new DiagnosticCode("CAP01", 60);
export const issueCAP02 = new DiagnosticCode("CAP02", 61);
export const issueCAP03 = new DiagnosticCode("CAP03", 62);
export const issueCAP04 = new DiagnosticCode("CAP04", 63);
export const issueSIG09 = new DiagnosticCode("SIG09", 64);
export const issueIMPL01 = new DiagnosticCode("IMPL01", 65);
export const issueIMPL02 = new DiagnosticCode("IMPL02", 66);
export const issueKIND01 = new DiagnosticCode("KIND01", 67);
export const issueKIND02 = new Code<Difference>("KIND02", 68);
export const issueOP01 = new DiagnosticCode("OP01", 69);
export const issueOP02 = new DiagnosticCode("OP02", 70);
export const issueOP03 = new DiagnosticCode("OP03", 71);
export const issueSIG10 = new DiagnosticCode("SIG10", 72);
export const issueSIG11 = new DiagnosticCode("SIG11", 133);
export const issueSIG12 = new DiagnosticCode("SIG12", 150);
export const issueBOUND01 = new DiagnosticCode("BOUND01", 73);
export const issueCALL06 = new DiagnosticCode("CALL06", 74);
export const issueFINALLY01 = new DiagnosticCode("FINALLY01", 185);
export const issueFINALLY02 = new DiagnosticCode("FINALLY02", 186);
export const issueLOOP01 = new DiagnosticCode("LOOP01", 75);
export const issueLOOP02 = new DiagnosticCode("LOOP02", 76);
export const issueLOOP03 = new Code<Difference>("LOOP03", 131);
export const issueLOOP04 = new DiagnosticCode("LOOP04", 171);
export const issueTEXT01 = new DiagnosticCode("TEXT01", 132);
export const issueCONST01 = new DiagnosticCode("CONST01", 77);
export const issueCONST02 = new DiagnosticCode("CONST02", 78);
export const issueCONST03 = new DiagnosticCode("CONST03", 79);
export const issueCONST04 = new Code<FaultReport>("CONST04", 80);
export const issueKIND03 = new DiagnosticCode("KIND03", 81);
export const issueMOVE01 = new DiagnosticCode("MOVE01", 82);
export const issueMOVE02 = new DiagnosticCode("MOVE02", 83);
export const issueINDEX01 = new Code<Difference>("INDEX01", 84);
export const issueINDEX02 = new Code<Difference>("INDEX02", 85);
export const issueARROW01 = new DiagnosticCode("ARROW01", 86);
export const issueARROW02 = new DiagnosticCode("ARROW02", 87);
export const issueORIGIN01 = new DiagnosticCode("ORIGIN01", 88);
export const issueORIGIN02 = new DiagnosticCode("ORIGIN02", 89);
export const issueLOAN01 = new DiagnosticCode("LOAN01", 90);
export const issueLOAN02 = new DiagnosticCode("LOAN02", 91);
export const issueEXTERNAL01 = new DiagnosticCode("EXTERNAL01", 92);
export const issueEXTERNAL02 = new DiagnosticCode("EXTERNAL02", 93);
export const issueEXTERNAL03 = new DiagnosticCode("EXTERNAL03", 130);
export const issueUNSAFE01 = new DiagnosticCode("UNSAFE01", 94);
export const issueUNSAFE02 = new DiagnosticCode("UNSAFE02", 95);
export const issueUNSAFE03 = new DiagnosticCode("UNSAFE03", 96);
export const issueRESOURCE01 = new DiagnosticCode("RESOURCE01", 97);
export const issueDROP01 = new DiagnosticCode("DROP01", 100);
export const issueDROP02 = new DiagnosticCode("DROP02", 101);
export const issueDROP03 = new DiagnosticCode("DROP03", 102);
export const issueFINISH01 = new DiagnosticCode("FINISH01", 103);
export const issueFINISH02 = new DiagnosticCode("FINISH02", 104);
export const issueFINISH03 = new DiagnosticCode("FINISH03", 105);
export const issueCLOSE01 = new DiagnosticCode("CLOSE01", 106);
export const issueSUSPEND01 = new DiagnosticCode("SUSPEND01", 120);
export const issueSUSPEND02 = new DiagnosticCode("SUSPEND02", 121);
export const issueSUSPEND03 = new DiagnosticCode("SUSPEND03", 122);
export const issueSEND01 = new DiagnosticCode("SEND01", 123);
export const issueRECORD01 = new Code<Reference>("RECORD01", 140);
export const issueRECORD02 = new DiagnosticCode("RECORD02", 141);
export const issueSWITCH01 = new Code<Reference>("SWITCH01", 142);
export const issueSWITCH02 = new DiagnosticCode("SWITCH02", 143);
export const issueSWITCH03 = new DiagnosticCode("SWITCH03", 144);
export const issueSWITCH04 = new DiagnosticCode("SWITCH04", 145);
export const issueSWITCH05 = new DiagnosticCode("SWITCH05", 172);
export const issueASSIGN01 = new DiagnosticCode("ASSIGN01", 170);
export const issueSHAPE01 = new Code<Reference>("SHAPE01", 146);
export const issueSHAPE02 = new DiagnosticCode("SHAPE02", 147);
export const issuePATTERN01 = new Code<Difference>("PATTERN01", 152);
export const issuePATTERN02 = new DiagnosticCode("PATTERN02", 153);
export const issuePATTERN03 = new DiagnosticCode("PATTERN03", 154);
export const issuePATTERN04 = new DiagnosticCode("PATTERN04", 155);
export const issueRESULT02 = new DiagnosticCode("RESULT02", 149);
export const issueCODE01 = new DiagnosticCode("CODE01", 167);
export const issueCODE02 = new DiagnosticCode("CODE02", 156);
export const issueCODE03 = new DiagnosticCode("CODE03", 168);
export const issueCODE04 = new DiagnosticCode("CODE04", 169);
export const issueCODE05 = new DiagnosticCode("CODE05", 158);
export const issueCODE06 = new Code<Reference>("CODE06", 159);
export const issueCODE07 = new DiagnosticCode("CODE07", 160);
export const issueRESULT01 = new Code<Unavailable>("RESULT01", 151);
export const issueAST01 = new DiagnosticCode("AST01", 162);
export const issueAST02 = new Code<Unavailable>("AST02", 163);
export const issueAST03 = new DiagnosticCode("AST03", 164);
export const issueAST04 = new DiagnosticCode("AST04", 165);
export const issueAST05 = new DiagnosticCode("AST05", 166);
export const issueAST06 = new Code<Unavailable>("AST06", 161);
export const issueKERNEL01 = new DiagnosticCode("KERNEL01", 175);
export const issueKERNEL02 = new DiagnosticCode("KERNEL02", 176);
export const issueKERNEL03 = new DiagnosticCode("KERNEL03", 177);
export const issueKERNEL04 = new DiagnosticCode("KERNEL04", 178);
export const issueKERNEL05 = new DiagnosticCode("KERNEL05", 179);
export const issueKERNEL06 = new DiagnosticCode("KERNEL06", 180);
export const issueATTR01 = new DiagnosticCode("ATTR01", 181);
export const issueATTR02 = new DiagnosticCode("ATTR02", 182);
export const issueATTR03 = new DiagnosticCode("ATTR03", 183);
