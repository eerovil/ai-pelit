// The levels: each is one full sleigh, a letter for each present, and the kinds of some of them.
// Made by a generator that kept boards with at most six answers, in the order of how long a search
// for an answer is (the number at the end: search steps per answer).
var TASOT = [
  { name: 'Potkukelkka', levels: [
    { rows: ['ADDDD', 'AAADE', 'BFAEE', 'BFFCC', 'BBFCC'], kinds: {}, work: 110 },
    { rows: ['DDCCC', 'DDAAA', 'DEAFF', 'EEBBF', 'EBBFF'], kinds: {}, work: 170 },
    { rows: ['CEAAA', 'CEEEA', 'CBBDA', 'CBFDD', 'BBFFD'], kinds: {}, work: 220 },
    { rows: ['BAAAA', 'BBBBD', 'CCDDD', 'CCEDF', 'EEEFF'], kinds: {}, work: 280 },
    { rows: ['EBBBB', 'EEDCC', 'DDDCA', 'DFFCA', 'FFFFA'], kinds: {}, work: 351 },
    { rows: ['DBBBB', 'DDFFF', 'DCEEE', 'ACCCE', 'AAAAE'], kinds: {}, work: 536 }
  ] },
  { name: 'Lasitavaraa', levels: [
    { rows: ['BGDFFE', 'BGDDFE', 'BGGDAE', 'BGCAAA', 'BCCCCA'], kinds: { E: 'lasi', F: 'lasi' }, work: 542 },
    { rows: ['CCFFDD', 'CCEFDD', 'CEEBBA', 'CEBBAA', 'GGGGAA'], kinds: { C: 'lasi', D: 'lasi' }, work: 705 },
    { rows: ['BBBFAA', 'BDFFAA', 'DDDFEE', 'CGGFEE', 'CCGGEE'], kinds: { A: 'lasi', B: 'lasi' }, work: 849 },
    { rows: ['GGAAAD', 'FGADDD', 'FFABCC', 'EFBBCC', 'EEEBBC'], kinds: { A: 'lasi', G: 'lasi' }, work: 999 },
    { rows: ['AAAADD', 'GGGGDD', 'CFFGBB', 'CCFFEB', 'CCFEEE'], kinds: { A: 'lasi', D: 'lasi' }, work: 1199 },
    { rows: ['DBBFFF', 'DBGGGF', 'DEEGAA', 'EEAAAC', 'EECCCC'], kinds: { B: 'lasi', D: 'lasi' }, work: 1492 }
  ] },
  { name: 'Painavat paketit', levels: [
    { rows: ['.DCCH.', 'FDCCHH', 'FDCEEH', 'FGGBEE', 'FGBBEA', 'GGBAAA'], kinds: { A: 'raskas', F: 'lasi', G: 'raskas' }, work: 1246 },
    { rows: ['.CCDA.', 'CCDDAA', 'EEEDAA', 'EGBBAF', 'GGBBFF', 'GHHHFF'], kinds: { C: 'lasi', G: 'raskas', H: 'raskas' }, work: 1498 },
    { rows: ['.HHHF.', 'EEEHFF', 'EAGGGG', 'BAAAGD', 'BCADDD', 'BCCCCD'], kinds: { B: 'raskas', D: 'raskas', H: 'lasi' }, work: 1778 },
    { rows: ['.HHBB.', 'CCHEBB', 'CFEEEG', 'CFFDDG', 'CFDDGG', 'CFDAAA'], kinds: { A: 'raskas', B: 'lasi', F: 'raskas' }, work: 2092 },
    { rows: ['.AAEE.', 'DAGGEE', 'DAGBBB', 'DCBBFF', 'DCCHFF', 'CCHHHF'], kinds: { A: 'lasi', C: 'raskas', F: 'raskas' }, work: 2298 },
    { rows: ['.HHDD.', 'HHHDDD', 'BBBBFF', 'BGGCCF', 'GGEECC', 'GEEAAA'], kinds: { D: 'lasi', E: 'raskas', G: 'raskas' }, work: 2654 }
  ] },
  { name: 'Koira ja kinkku', levels: [
    { rows: ['CCFFHH', 'CCFHHD', 'ECFFDD', 'EBGGDA', 'EBGGAA', 'EBBAAA'], kinds: { B: 'kinkku', C: 'lasi', H: 'koira' }, work: 2288 },
    { rows: ['EEEEFF', 'HHBBGF', 'HHBGGF', 'CCBGAA', 'CDDDAA', 'CCDDDA'], kinds: { C: 'kinkku', E: 'koira', F: 'lasi' }, work: 2693 },
    { rows: ['BBBCCC', 'ABHCGC', 'ADHHGG', 'ADDHHG', 'AFDEEG', 'AFFEEE'], kinds: { B: 'lasi', C: 'kinkku', D: 'koira' }, work: 3169 },
    { rows: ['EEFFDC', 'EEFDDC', 'HFFBDC', 'HHBBDG', 'HBBGGG', 'HAAAAA'], kinds: { C: 'kinkku', E: 'lasi', F: 'koira' }, work: 3686 },
    { rows: ['GGGAAA', 'GEGBBA', 'CEEEBD', 'CHEFBD', 'CHHFDD', 'CHFFFD'], kinds: { A: 'koira', F: 'kinkku', G: 'lasi' }, work: 4638 },
    { rows: ['EEEEFF', 'GGGGFF', 'CCGAFF', 'CAAAAB', 'CCHHBB', 'DDDHHB'], kinds: { F: 'lasi', G: 'kinkku', H: 'koira' }, work: 6714 }
  ] },
  { name: 'Pukin suuri reki', levels: [
    { rows: ['.FCCEA.', 'BFCCEAA', 'BFFHEEA', 'BFDHHHA', 'BIDDGHG', 'IIDDGGG'], kinds: { A: 'kinkku', B: 'lasi', C: 'lasi', D: 'raskas', F: 'koira' }, work: 4808 },
    { rows: ['.IEEEA.', 'IIIIEAA', 'HHHHEAG', 'CHHDFFG', 'CCDDFFG', 'CCDBBBB'], kinds: { A: 'lasi', C: 'kinkku', D: 'raskas', E: 'lasi', I: 'koira' }, work: 5736 },
    { rows: ['.FFBBB.', 'FFFBAAI', 'GGFCAII', 'GGCCADE', 'GGCHDDE', 'HHHHHDE'], kinds: { A: 'koira', B: 'lasi', E: 'raskas', F: 'lasi', H: 'kinkku' }, work: 7497 },
    { rows: ['.GDDFF.', 'GGDEFFH', 'CGDEEHH', 'CGDEEHA', 'CCCBBAA', 'IIIIBAA'], kinds: { A: 'koira', B: 'raskas', D: 'lasi', F: 'lasi', I: 'kinkku' }, work: 9274 },
    { rows: ['.EECHH.', 'DECCHHH', 'DECIIAA', 'DFIIGAA', 'FFIGGGA', 'BBBBGGA'], kinds: { D: 'lasi', E: 'lasi', F: 'kinkku', G: 'raskas', H: 'koira' }, work: 17960 },
    { rows: ['.FGGGG.', 'IFFCGBD', 'IFFCCBD', 'IECCABD', 'EEHAABD', 'HHHHAAD'], kinds: { A: 'raskas', D: 'kinkku', G: 'lasi', H: 'koira', I: 'lasi' }, work: 47945 }
  ] }
];
