// English side: undo inflections ("ran" → run + past) and guess from nearby words
// whether a word is being used as a noun or a verb. Used by the background (to find
// candidates) and the content script (to read context).
'use strict';

const EN = (() => {
  // base: [past, past participle]
  const IRREG = `arise arose arisen|awake awoke awoken|be was been|bear bore borne|beat beat beaten|become became become|begin began begun|bend bent bent|bet bet bet|bind bound bound|bite bit bitten|bleed bled bled|blow blew blown|break broke broken|breed bred bred|bring brought brought|build built built|burn burnt burnt|burst burst burst|buy bought bought|catch caught caught|choose chose chosen|cling clung clung|come came come|cost cost cost|creep crept crept|cut cut cut|deal dealt dealt|dig dug dug|do did done|draw drew drawn|dream dreamt dreamt|drink drank drunk|drive drove driven|eat ate eaten|fall fell fallen|feed fed fed|feel felt felt|fight fought fought|find found found|flee fled fled|fly flew flown|forbid forbade forbidden|forget forgot forgotten|forgive forgave forgiven|freeze froze frozen|get got gotten|give gave given|go went gone|grind  ground|grow grew grown|hang hung hung|have had had|hear heard heard|hide hid hidden|hit hit hit|hold held held|hurt hurt hurt|keep kept kept|kneel knelt knelt|know knew known|lay laid laid|lead led led|lean leant leant|leap leapt leapt|learn learnt learnt|leave left left|lend lent lent|let let let|lie lay lain|light lit lit|lose lost lost|make made made|mean meant meant|meet met met|pay paid paid|put put put|quit quit quit|read read read|ride rode ridden|ring rang rung|rise rose risen|run ran run|say said said|see saw seen|seek sought sought|sell sold sold|send sent sent|set set set|sew sewed sewn|shake shook shaken|shine shone shone|shoot shot shot|show showed shown|shrink shrank shrunk|shut shut shut|sing sang sung|sink sank sunk|sit sat sat|sleep slept slept|slide slid slid|speak spoke spoken|speed sped sped|spend spent spent|spin spun spun|spit spat spat|split split split|spread spread spread|spring sprang sprung|stand stood stood|steal stole stolen|stick stuck stuck|sting stung stung|stink stank stunk|strike struck struck|swear swore sworn|sweep swept swept|swim swam swum|swing swung swung|take took taken|teach taught taught|tear tore torn|tell told told|think thought thought|throw threw thrown|understand understood understood|wake woke woken|wear wore worn|weep wept wept|win won won|wind wound wound|write wrote written`;
  const PAST = new Map(), PP = new Map();
  for (const t of IRREG.split('|')) {
    const [b, p, pp] = t.split(' ');
    if (!PAST.has(p)) PAST.set(p, []); PAST.get(p).push(b);
    if (!PP.has(pp)) PP.set(pp, []); PP.get(pp).push(b);
  }
  PAST.set('were', ['be']); PAST.set('dreamed', ['dream']); PAST.set('learned', ['learn']); PAST.set('burned', ['burn']); PP.set('got', ['get']); PP.set('proven', ['prove']);
  const PLURAL = { men: 'man', women: 'woman', children: 'child', feet: 'foot', teeth: 'tooth', mice: 'mouse', people: 'person', geese: 'goose',
    lives: 'life', knives: 'knife', wives: 'wife', leaves: 'leaf', wolves: 'wolf', halves: 'half', shelves: 'shelf', thieves: 'thief', loaves: 'loaf', selves: 'self', calves: 'calf' };
  const COMP = { better: 'good', best: 'good', worse: 'bad', worst: 'bad', more: '', most: '', less: '', least: '' };

  // Words never replaced: grammar words whose Japanese "translation" would be wrong more often than right.
  const STOP = new Set(`a an the and or but nor so yet for if then than that this these those there here where when what which who whom whose why how
    i me my mine you your yours he him his she her hers it its we us our ours they them their theirs myself yourself himself herself itself ourselves themselves
    be am is are was were been being have has had having do does did done doing will would shall should can could may might must ought
    not no yes to of in on at by with from up down out off over under into onto about above below across after before behind between beyond through during
    without within along among around against toward towards upon via per like as just also too very quite rather really only even still already
    all any some each every both either neither few many much more most less least other another such same own
    one two three four five six seven eight nine ten first second last next
    want wants wanted need needs needed try tries tried help helps helped seem seems seemed get got gets getting make made makes making let lets go goes went gone going thing things way ways lot lots kind kinds sort type
    s t ll ve re d m don doesn didn won isn aren wasn weren hasn haven hadn wouldn shouldn couldn mustn can't won't don't doesn't didn't isn't aren't
    oh ok okay hey hi hello please thanks thank mr mrs ms dr etc vs`.split(/\s+/));

  // English words that mean very different things (bank: 銀行 / 岸). Skipped unless you  guessing on.
  const AMBIGUOUS = new Set(`full little company show shows bank bark bat bear bill bit bolt bow box can case cell  charge check clip club coach count court crane cross date deal  draft
    express fair fan fast figure file fine fire firm fit flat fly  form game  grade ground  hard  hit interest  jam key kind  last lead leave
     light line lock log long match matter mean mine miss mold mole note novel  organ pack   part pass patient peer pen pick pitch  plain  
    point pole pool post pound present press pupil race rank rare record  right ring rock roll  root rose row ruler run safe saw scale  seal  second sentence
    serve set shed sheet  shot sign sink skip slip  space spell spring square stable staff stalk stamp   state stick stock  strike suit  tank
    tear term tie tip tire top track  trip trunk turn type   well will wind yard`.split(/\s+/));

  // Common English words whose Japanese match is only a side meaning that rarely fits
  // ("one single aspect" → 独身 "unmarried", "the rest" → 他, "soon" → もう). For these only a
  // Japanese word whose MAIN meaning is the English word is used. From an audit of 5,000 known words (1.1.0).
  const MAIN_ONLY = new Set(`single top rest soon quietly deeply lately note view post tip nice cap little ruler hollow fine lost public assume exist
    unlucky amazing free ready regular proper summary said average words file cost base rank square term firm track bill score issue process
    project club pop gay sticks singing drive plot script volume novel mean lay trying posing raising guts despise fail defect icon goal
    tee dong pan bel dummy draft leading crown post stool sake vary swap rear join flood restore retire sweet worth anyway kindly often
    lower alight suspend confer faculty nut spend overdo issue unsew parsing undo improve holding opening leaving lid cap rank pit pip
    spoils belay chances fail seduce temper peer erect storage minutes several tone scope humor agency recess decline base range slight
    close vacuum blank ruler tip trend brother compact patch shoot crack defect ounce nice affair bayonet select expect despise utter
    source signify current broach limits bound private aged hail knack mature credit later aspect public immense binding taking wild
    express lift guts stir assume nearest closing settle fine unlucky exist plane serving shyster unhappy entry hill attend educate
    manage sting labor inquire implore toe digit capital lodge flatter hearing truly block wheel adopt produce agree observe spot
    true initial volume novel kid dry know grave suggest ace nerves friends salty amazing regular proper sprout sprite singing former
    lay active trying posing earlier bright eve wholly gist massive dale pop sole yard sticks rare curious drive civil raising eating
    product object rack greatly secure loud gay sending midway night lacking wealth plot share club breadth upset staple custody free
    neglect arrive script ready seeing shrub bush chap wedge said average mean pack persons receipt mild lamp glow words noise amber
    rouge shell mill outer leisure summary file depart strain pretext egg spawn axiom jar invalid cost waste atom tasty showing lap`.split(/\s+/));

  const DET = new Set('a an the my your his her its our their this that these those some any no every each many much several few such another other whose what which'.split(' '));
  const SUBJ = new Set('i you we they he she it who people'.split(' '));
  const MODAL = new Set('to will would can could should shall may might must cannot let\'s lets please don\'t doesn\'t didn\'t won\'t can\'t couldn\'t wouldn\'t shouldn\'t'.split(' '));
  const BE_PRES = new Set(['am', 'is', 'are', "'m", "'re", "'s", 'be']);
  const BE_PAST = new Set(['was', 'were']);
  const HAVE = new Set(['have', 'has', 'had', "'ve", "'d", 'having']);
  const PREP = new Set('of in on at by with from into onto for about under over through after before without'.split(' '));

  const VOWEL = /[aeiou]/;
  // Every way to read `w` as lemma + inflection. Inflections: base, pl, s3 (he eats), past, pp, ing, er, est.
  function analyze(w) {
    w = w.toLowerCase().replace(/’/g, "'");
    // "spent", "broken": read as the verb form, not as a separate adjective
    const out = PAST.has(w) && !PAST.get(w).includes(w) || PP.has(w) && !PP.get(w).includes(w) ? [] : [{ lemma: w, infl: 'base' }];
    const add = (lemma, infl) => { if (lemma && lemma.length > 1 && !out.some(o => o.lemma === lemma && o.infl === infl)) out.push({ lemma, infl }); };
    if (PLURAL[w]) add(PLURAL[w], 'pl');
    for (const b of PAST.get(w) || []) add(b, 'past');
    for (const b of PP.get(w) || []) add(b, 'pp');
    if (COMP[w]) add(COMP[w], w.endsWith('st') ? 'est' : 'er');
    if (w.endsWith("'s")) add(w.slice(0, -2), 'poss');
    // -s / -es / -ies
    if (/ies$/.test(w)) { add(w.slice(0, -3) + 'y', 'pl'); add(w.slice(0, -3) + 'y', 's3'); }
    else if (/(s|x|z|ch|sh|o)es$/.test(w)) { add(w.slice(0, -2), 'pl'); add(w.slice(0, -2), 's3'); add(w.slice(0, -1), 'pl'); add(w.slice(0, -1), 's3'); }
    else if (/[^su']s$/.test(w)) { add(w.slice(0, -1), 'pl'); add(w.slice(0, -1), 's3'); }
    if (/ves$/.test(w)) { add(w.slice(0, -3) + 'f', 'pl'); add(w.slice(0, -3) + 'fe', 'pl'); }
    // -ed
    if (/ied$/.test(w)) { add(w.slice(0, -3) + 'y', 'past'); add(w.slice(0, -3) + 'y', 'pp'); }
    else if (/ed$/.test(w)) {
      const s = w.slice(0, -2);
      for (const l of [s, w.slice(0, -1), /([b-df-hj-np-tv-z])\1$/.test(s) ? s.slice(0, -1) : null]) { add(l, 'past'); add(l, 'pp'); }
    }
    // -ing
    if (/ing$/.test(w) && w.length > 4) {
      const s = w.slice(0, -3);
      add(s, 'ing'); add(s + 'e', 'ing');
      if (/([b-df-hj-np-tv-z])\1$/.test(s)) add(s.slice(0, -1), 'ing');
      if (/y$/.test(s)) add(s.slice(0, -1) + 'ie', 'ing');
    }
    // -er / -est (adjectives)
    for (const [suf, infl] of [['est', 'est'], ['er', 'er']]) {
      if (!w.endsWith(suf) || w.length < suf.length + 3) continue;
      const s = w.slice(0, -suf.length);
      add(s, infl); add(s + 'e', infl);
      if (/i$/.test(s)) add(s.slice(0, -1) + 'y', infl);
      if (/([b-df-hj-np-tv-z])\1$/.test(s)) add(s.slice(0, -1), infl);
    }
    return out;
  }

  // Classes an inflection can belong to
  const INFL_CLASS = { base: ['n', 'v', 'a', 'd'], pl: ['n'], poss: ['n'], s3: ['v'], past: ['v'], pp: ['v'], ing: ['v'], er: ['a'], est: ['a'] };

  // Look at the words just before (prev = nearest first) to guess noun vs verb.
  // Returns 'N' (noun slot), 'V' (verb slot) or '' (can't tell).
  function slot(prev) {
    const p = prev[0], p2 = prev[1];
    if (!p) return '';
    if (DET.has(p)) return 'N';
    // "a balanced approach", "the final exam": determiner + adjective → noun slot
    if (p2 && DET.has(p2) && /(ed|al|ful|ive|ous|ic|ble|ent|ant|ary|less|ish|est)$/.test(p)) return 'N';
    if (MODAL.has(p) || SUBJ.has(p)) return 'V';
    if (p === 'not' && p2 && (MODAL.has(p2) || p2 === 'do' || p2 === 'does' || p2 === 'did')) return 'V';
    if (PREP.has(p) && p !== 'to') return 'N';
    if (BE_PRES.has(p) || BE_PAST.has(p)) return 'A'; // "is big" / "is running": adjective or -ing / passive
    return '';
  }

  return { analyze, INFL_CLASS, STOP, AMBIGUOUS, MAIN_ONLY, DET, SUBJ, MODAL, BE_PRES, BE_PAST, HAVE, PREP, slot };
})();
if (typeof module !== 'undefined') module.exports = EN;
