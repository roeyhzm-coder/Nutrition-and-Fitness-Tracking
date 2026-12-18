import type { ReactNode } from 'react'
import { isParalletteExercise } from '../lib/parallettes'

/**
 * Stick-figure illustrations (64×64 viewBox) for home calisthenics and
 * streetlifting exercises, drawn to read at 44–56 px on a dark slate badge.
 * The kind is resolved from the exercise name (Hebrew or English), so Block 3,
 * the Exercise Library and any custom exercise all get a matching figure.
 *
 * Palette: figure = white (currentColor), equipment (bar / floor / bench /
 * wall / box) = cyan, loads = amber, movement cues = rose arrows.
 * Every pull-up variant shows the TOP of the rep: head clearly above the bar.
 */

export type ExerciseFigureKind =
  | 'weightedPull'
  | 'weightedChin'
  | 'archerPull'
  | 'oneArmChin'
  | 'explosivePull'
  | 'muscleUp'
  | 'straightBarDips'
  | 'frontLeverRow'
  | 'oneArmHang'
  | 'deadHang'
  | 'kneeRaise'
  | 'farmerHold'
  | 'gluteBridge'
  | 'nordic'
  | 'sidePlank'
  | 'russianTwist'
  | 'crow'
  | 'tuckPlanche'
  | 'kickback'
  | 'pullUp'
  | 'toesToBar'
  | 'windshieldWipers'
  | 'invertedRow'
  | 'weightedDips'
  | 'dips'
  | 'dumbbellRow'
  | 'rearDeltFly'
  | 'hammerCurl'
  | 'inclineCurl'
  | 'skullCrusher'
  | 'overheadExtension'
  | 'tricepsPushdown'
  | 'benchPress'
  | 'hspu'
  | 'handstand'
  | 'pikePush'
  | 'pseudoPlanche'
  | 'declinePush'
  | 'pushUp'
  | 'pistol'
  | 'gobletSquat'
  | 'wallSit'
  | 'calfRaise'
  | 'bulgarian'
  | 'singleLegRdl'
  | 'lateralRaise'
  | 'shoulderPress'
  | 'squat'
  | 'row'
  | 'lSit'
  | 'plank'
  | 'core'
  | 'cardio'
  | 'physique'
  | 'singleLegStand'
  | 'singleLegCalfRaise'
  | 'bStanceRdl'
  | 'inclinePress'
  | 'jumpSquat'
  | 'heelPulls'
  | 'kickUp'
  | 'handstandLegLift'
  | 'frogStretch'
  | 'pancake'
  | 'hspuFull'
  | 'parallette-pushup'
  | 'parallette-hspu'
  | 'parallette-pike'
  | 'parallette-planche'
  | 'parallette-lsit'
  | 'parallette-triceps'
  | 'generic'

/** Movements on the parallettes; tried before RULES, only for parallette names. */
const PARALLETTE_RULES: readonly [ExerciseFigureKind, RegExp][] = [
  ['parallette-hspu', /hspu|עמידת ידיים|handstand/i],
  ['parallette-pike', /pike|פייק/i],
  ['parallette-lsit', /l-?sit/i],
  ['parallette-triceps', /פשיטת מרפקים|triceps|יד אחורית/i],
  // Before the planche hold: a pseudo planche push-up is a push-up.
  ['parallette-pushup', /שכיבות|push[-\s]*ups?/i],
  ['parallette-planche', /פלאנש|planche/i],
]

/** Ordered: the first matching rule wins, so specific patterns come first. */
const RULES: readonly [ExerciseFigureKind, RegExp][] = [
  // Block 3 weeks 6-12 and the rest-day mini-sessions, ahead of every broad rule
  // that shares a word with them (wall, kick, handstand, RDL, overhead).
  ['heelPulls', /משיכות עקבים|heel\s*(&|and)?\s*(toe)?\s*pulls?/i],
  ['kickUp', /עלייה בבעיטה|kick[-\s]*up/i],
  ['frogStretch', /צפרדע|\bfrog\b/i],
  ['pancake', /pancake|פנקייק/i],
  ['handstandLegLift', /עמידת ידיים.*הרחקת רגל|handstand.*leg\s*lift/i],
  ['hspuFull', /hspu טווח מלא|full\s*(chest[-\s]*to[-\s]*wall\s*)?hspu/i],
  ['singleLegStand', /עמידה על רגל אחת|single[-\s]*leg\s*(stand|balance)/i],
  ['singleLegCalfRaise', /הרמ(ת|ות) עקב(ים)? על רגל אחת|single[-\s]*leg\s*calf/i],
  ['bStanceRdl', /עמידת b|b[-\s]*stance/i],
  ['jumpSquat', /ג['׳]אמפ|jump\s*squat/i],
  ['inclinePress', /לחיצת חזה בשיפוע חיובי|incline\s*(dumbbell\s*|db\s*)?(bench\s*)?press/i],
  ['frontLeverRow', /פרונט|front\s*lever/i],
  // Specific home-library patterns ahead of the broad rules that would catch
  // them ("תלייה" → one-arm hang, "ירך" → squat, "קיק" → cardio, "פלאנש" → pseudo).
  ['kneeRaise', /הרמות ברכיים|knee\s*raises?/i],
  ['deadHang', /תלייה (פסיבית|בשתי ידיים)|תלייה על מגבת|dead\s*hang|towel\s*hang/i],
  ['farmerHold', /farmer|החזקת משקולות|הליכת חקלאי/i],
  ['gluteBridge', /גשר ישבן|glute\s*bridge|hip\s*thrust/i],
  ['nordic', /נורדי|nordic/i],
  ['sidePlank', /פלאנק צידי|side\s*plank/i],
  ['russianTwist', /russian\s*twist|טוויסט רוסי/i],
  ['crow', /\bcrow\b|עורב/i],
  ['tuckPlanche', /tuck\s*planche|פלאנש מקופל/i],
  ['kickback', /kick\s*-?backs?|פשיטות מרפקים בהטיה/i],
  ['lateralRaise', /חתירה זקופה|upright\s*rows?/i],
  ['windshieldWipers', /וישרים|windshield/i],
  ['toesToBar', /toes\s*to\s*bar|\bttb\b|הרמת רגליים|רגליים ישרות למוט/i],
  ['muscleUp', /muscle[-\s]*up|עליית כוח/i],
  ['straightBarDips', /מוט ישר|straight\s*bar\s*dips?/i],
  ['archerPull', /archer\s*(pull|chin)|מתח\s*["״]?קשת/i],
  ['oneArmChin', /\boac\b|one[-\s]*arm\s*chin|מתח מלא ביד אחת|ירידה איטית ביד אחת/i],
  // Inverted rows on the dip bars are rows, not dips.
  ['invertedRow', /חתירה הפוכה|inverted\s*rows?|australian/i],
  // Before the one-arm hang: "חתירה ביד אחת" is a bent-over dumbbell row.
  ['dumbbellRow', /חתיר[הת]?\s*(ביד אחת|כפולה|עם משקולת|במשקולת)|dumbbell\s*rows?|bent[-\s]*over\s*(db\s*)?rows?|(single|one)[-\s]*arm\s*(dumbbell\s*)?rows?/i],
  ['oneArmHang', /תלי[יה]|\bhang\b|one[-\s]*arm|יד אחת/i],
  ['explosivePull', /מתפרץ.*מתח|מתח.*(מתפרץ|חזה)|chest\s*to\s*bar|high\s*pull/i],
  ['weightedChin', /מתח בנות|מתח בסופינציה|weighted\s*chin|chin[-\s]*ups?/i],
  ['weightedPull', /מתח.*(כבד|משקל|נפח מבוקר)|^מתח בנים$|weighted\s*pull/i],
  ['pullUp', /מתח|pull[-\s]*up|lat\s*pull|פולי עליון/i],
  ['rearDeltFly', /כתף אחורית|rear\s*delt|reverse\s*fly/i],
  ['hammerCurl', /פטיש|hammer|zottman|זוטמן|כפיפת מרפקים בעמידה|standing\s*curl/i],
  ['inclineCurl', /כפיפת מרפקים|כפיפות מרפקים|curl|ביספס|יד קדמית/i],
  ['skullCrusher', /skull|פשיטת מרפקים בשכיבה|פשיטה בשכיבה/i],
  ['overheadExtension', /מעל הראש|overhead\s*(triceps|extension)|french\s*press/i],
  // Narrow triceps dips are bodyweight dips, never a cable pushdown.
  ['dips', /מקבילים צרים|bench\s*dips?/i],
  ['tricepsPushdown', /פשיטת מרפקים|טרייספס|טריצפס|triceps|pushdown|יד אחורית/i],
  ['weightedDips', /מקבילים.*(כבד|משקל)|weighted\s*dips?/i],
  ['dips', /מקבילים|\bdips?\b/i],
  ['hspu', /hspu|לחיצת ידיים בעמידת ידיים/i],
  ['handstand', /עמידת ידיים|handstand/i],
  ['pikePush', /pike|פייק/i],
  ['pseudoPlanche', /פלאנש|planche/i],
  ['declinePush', /שיפוע שלילי|decline/i],
  ['pushUp', /שכיבות|push[-\s]*ups?/i],
  ['benchPress', /לחיצת חזה|bench\s*press|פרפר|chest\s*press|\bfly\b/i],
  ['pistol', /פיסטול|pistol|shrimp/i],
  ['gobletSquat', /גובלט|goblet/i],
  ['wallSit', /וול[-\s]*סיט|wall\s*sit/i],
  ['calfRaise', /תאומים|calf/i],
  ['bulgarian', /בולגרי|split\s*squat|לאנג|lunge|מכרע/i],
  ['singleLegRdl', /rdl|דדליפט|רומני|deadlift|hinge/i],
  ['lateralRaise', /הרחק|lateral|raise/i],
  ['shoulderPress', /לחיצת כתפיים|לחיצת ארנולד|arnold|כתפיים|shoulder|overhead|ohp/i],
  ['squat', /סקוואט|squat|רגליים|leg\s*press|ירך/i],
  ['row', /חתיר|\brows?\b/i],
  ['lSit', /l-?sit/i],
  ['plank', /פלאנק|plank/i],
  ['core', /בטן|crunch|ליבה|hollow|הולו|core|abs|אופניים|dragon\s*flag|human\s*flag|דגל/i],
  ['cardio', /שחי|swim|אינטרוול|interval|ריצ|run|קיק|kick|אופני כושר|cardio/i],
  ['physique', /משקל גוף|היקף|מותן|שומן|body\s*fat|waist|physique|גזרה/i],
]

export function exerciseFigureKind(name: string): ExerciseFigureKind {
  const text = name.trim()
  if (!text) return 'generic'
  if (isParalletteExercise(text)) {
    for (const [kind, re] of PARALLETTE_RULES) if (re.test(text)) return kind
  }
  for (const [kind, re] of RULES) if (re.test(text)) return kind
  return 'generic'
}

const FIGURE = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

const CUE = {
  fill: 'none',
  stroke: '#fb7185',
  strokeWidth: 2.2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

const PROP = {
  fill: 'none',
  stroke: '#67e8f9',
  strokeWidth: 2.2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

const WEIGHT = {
  fill: 'none',
  stroke: '#fbbf24',
  strokeWidth: 4,
  strokeLinecap: 'round' as const,
}

function Head({ cx, cy }: { cx: number; cy: number }) {
  return <circle cx={cx} cy={cy} r={4.6} fill="currentColor" stroke="none" />
}

function Floor({ y = 58 }: { y?: number }) {
  return <line x1={4} y1={y} x2={60} y2={y} {...PROP} strokeWidth={1.6} opacity={0.8} />
}

function Bar({ y = 8, x1 = 8, x2 = 56 }: { y?: number; x1?: number; x2?: number }) {
  return <line x1={x1} y1={y} x2={x2} y2={y} {...PROP} strokeWidth={2.6} />
}

/** Flat bench / box top at `y` from x1 to x2, legs down to the floor. */
function Bench({ x1, x2, y }: { x1: number; x2: number; y: number }) {
  return <path d={`M${x1} ${y} L${x2} ${y} M${x1 + 3} ${y} L${x1 + 3} 58 M${x2 - 3} ${y} L${x2 - 3} 58`} {...PROP} />
}

/** Low wooden parallette: rail from x1 to x2 at `y`, two short posts to the floor. */
function Parallette({ x1, x2, y = 48 }: { x1: number; x2: number; y?: number }) {
  return (
    <>
      <path d={`M${x1 + 2.5} ${y} L${x1 + 2.5} 58 M${x2 - 2.5} ${y} L${x2 - 2.5} 58`} {...PROP} />
      <path d={`M${x1} ${y} L${x2} ${y}`} {...PROP} strokeWidth={3} />
    </>
  )
}

/** Belt chain + plate hanging from the hips at (x, y). */
function BeltPlate({ x, y }: { x: number; y: number }) {
  return (
    <>
      <path d={`M${x} ${y} L${x} ${y + 5}`} {...PROP} strokeWidth={1.6} />
      <circle cx={x} cy={y + 10} r={5} fill="#fbbf24" stroke="none" />
      <circle cx={x} cy={y + 10} r={1.5} fill="#1e293b" stroke="none" />
    </>
  )
}

function arrowHead(x2: number, y2: number, angle: number): string {
  const len = 4
  const p = (a: number) => `${(x2 + Math.cos(a) * len).toFixed(1)} ${(y2 + Math.sin(a) * len).toFixed(1)}`
  return `M${p(angle + Math.PI * 0.8)} L${x2} ${y2} L${p(angle - Math.PI * 0.8)}`
}

/** Straight arrow from (x1,y1) to (x2,y2) with a head at the end. */
function Arrow({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) {
  const angle = Math.atan2(y2 - y1, x2 - x1)
  return <path d={`M${x1} ${y1} L${x2} ${y2} ${arrowHead(x2, y2, angle)}`} {...CUE} />
}

/** Quadratic arrow (x1,y1) → (x2,y2) bending through control (cx,cy). */
function CurvedArrow({ x1, y1, cx, cy, x2, y2 }: { x1: number; y1: number; cx: number; cy: number; x2: number; y2: number }) {
  const angle = Math.atan2(y2 - cy, x2 - cx)
  return <path d={`M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2} ${arrowHead(x2, y2, angle)}`} {...CUE} />
}

/** Top-of-rep pull: head above a bar at y=16, hands at ±`grip` from centre. */
function PullTop({ grip, elbow }: { grip: number; elbow: number }) {
  const l = 32 - grip
  const r = 32 + grip
  return (
    <>
      <Head cx={32} cy={9} />
      <path d={`M${l} 16 L${32 - elbow} 27 L27 21 L37 21 L${32 + elbow} 27 L${r} 16`} {...FIGURE} />
      <path d="M32 14 L32 37" {...FIGURE} />
    </>
  )
}

const kneesBentLegs = <path d="M32 37 L25 47 L27 56 M32 37 L39 47 L37 56" {...FIGURE} />

const FIGURES: Record<ExerciseFigureKind, ReactNode> = {
  // Deep push-up on parallettes: bottom of the rep, chest below the rails.
  'parallette-pushup': (
    <>
      <Floor />
      <Parallette x1={16} x2={34} y={45} />
      <Head cx={9} cy={45} />
      <path d="M15 48 L30 33 L28 45" {...FIGURE} />
      <path d="M15 48 L38 52 L57 56" {...FIGURE} />
      <Arrow x1={44} y1={42} x2={44} y2={26} />
    </>
  ),
  // Deficit wall HSPU: a parallette under each hand, head lowered between the rails.
  'parallette-hspu': (
    <>
      <Floor />
      <line x1={59} y1={3} x2={59} y2={58} {...PROP} />
      <Parallette x1={17} x2={29} y={48} />
      <Parallette x1={43} x2={55} y={48} />
      <Head cx={36} cy={52} />
      <path d="M49 48 L53 38 L40 40 L27 37 L23 48" {...FIGURE} />
      <path d="M40 40 L47 25 L55 9 L58 8" {...FIGURE} />
      <Arrow x1={10} y1={44} x2={10} y2={20} />
    </>
  ),
  // Deficit elevated pike: feet on the bench, hips high, head dropping past the rail.
  'parallette-pike': (
    <>
      <Floor />
      <Bench x1={44} x2={60} y={36} />
      <Parallette x1={17} x2={35} y={47} />
      <Head cx={10} cy={46} />
      <path d="M52 35 L33 11 L16 38" {...FIGURE} />
      <path d="M16 38 L28 36 L26 47" {...FIGURE} />
      <Arrow x1={8} y1={34} x2={8} y2={16} />
    </>
  ),
  // Tuck planche on parallettes: locked arms, shoulders ahead of the hands, knees tucked.
  'parallette-planche': (
    <>
      <Floor />
      <Parallette x1={21} x2={43} y={48} />
      <Head cx={16} cy={27} />
      <path d="M32 48 L25 29" {...FIGURE} />
      <path d="M22 29 L44 25" {...FIGURE} />
      <path d="M44 25 L36 37 L49 38" {...FIGURE} />
      <Arrow x1={42} y1={13} x2={24} y2={13} />
    </>
  ),
  // L-sit on parallettes: arms locked, shoulders pressed down, legs lifted level.
  'parallette-lsit': (
    <>
      <Floor />
      <Parallette x1={11} x2={33} y={48} />
      <Head cx={25} cy={15} />
      <path d="M25 21 L27 43" {...FIGURE} />
      <path d="M25 25 L21 48" {...FIGURE} />
      <path d="M27 43 L58 41" {...FIGURE} />
      <Arrow x1={47} y1={33} x2={47} y2={18} />
    </>
  ),
  // Bodyweight triceps extension: hands on the rail ahead, elbows dropping, forehead under it.
  'parallette-triceps': (
    <>
      <Floor />
      <Parallette x1={4} x2={18} y={43} />
      <path d="M10 43 L22 54 L32 43" {...FIGURE} />
      <Head cx={24} cy={40} />
      <path d="M32 43 L45 49 L58 56" {...FIGURE} />
      <CurvedArrow x1={18} y1={30} cx={26} cy={18} x2={40} y2={22} />
    </>
  ),
  // Full-range chest-to-wall HSPU: bottom position, elbows bent, head at the floor.
  hspuFull: (
    <>
      <Floor />
      <line x1={56} y1={3} x2={56} y2={58} {...PROP} />
      <Head cx={35} cy={52} />
      <path d="M44 57 L52 49 L41 44 L30 48 L27 57" {...FIGURE} />
      <path d="M41 44 L46 28 L52 10 L55 9" {...FIGURE} />
      <Arrow x1={14} y1={30} x2={14} y2={52} />
      <Arrow x1={22} y1={40} x2={22} y2={18} />
    </>
  ),
  // Back to the wall: one heel touching, the other pulled off into balance.
  heelPulls: (
    <>
      <Floor />
      <line x1={56} y1={3} x2={56} y2={58} {...PROP} />
      <path d="M36 57 L37 42" {...FIGURE} />
      <Head cx={42} cy={49} />
      <path d="M37 42 L39 25" {...FIGURE} />
      <path d="M39 25 L46 14 L54 7" {...FIGURE} />
      <path d="M39 25 L38 5" {...FIGURE} />
      <Arrow x1={34} y1={11} x2={18} y2={11} />
    </>
  ),
  // Kick-up: hands down, one leg swinging up, the other pushing off the floor.
  kickUp: (
    <>
      <Floor />
      <line x1={59} y1={3} x2={59} y2={58} {...PROP} />
      <path d="M44 57 L41 42" {...FIGURE} />
      <Head cx={49} cy={46} />
      <path d="M41 42 L32 27" {...FIGURE} />
      <path d="M32 27 L24 6" {...FIGURE} />
      <path d="M32 27 L19 39 L12 56" {...FIGURE} />
      <CurvedArrow x1={32} y1={6} cx={42} cy={4} x2={51} y2={13} />
    </>
  ),
  // Chest-to-wall handstand, one leg lifted off the wall to the side.
  handstandLegLift: (
    <>
      <Floor />
      <line x1={56} y1={3} x2={56} y2={58} {...PROP} />
      <path d="M38 57 L40 42" {...FIGURE} />
      <Head cx={34} cy={50} />
      <path d="M40 42 L44 27" {...FIGURE} />
      <path d="M44 27 L52 6 L55 5" {...FIGURE} />
      <path d="M44 27 L26 12" {...FIGURE} />
      <CurvedArrow x1={42} y1={5} cx={32} cy={2} x2={20} y2={8} />
    </>
  ),
  // Frog stretch from above-behind: forearms down, knees wide, hips rocking back.
  frogStretch: (
    <>
      <Floor />
      <Head cx={32} cy={22} />
      <path d="M32 28 L32 42" {...FIGURE} />
      <path d="M32 29 L22 36 L22 46 M32 29 L42 36 L42 46" {...FIGURE} />
      <path d="M32 42 L13 46 L13 57 M32 42 L51 46 L51 57" {...FIGURE} />
      <Arrow x1={26} y1={10} x2={12} y2={10} />
      <Arrow x1={38} y1={10} x2={52} y2={10} />
    </>
  ),
  // Pancake: wide straddle seat, chest folding forward to the floor.
  pancake: (
    <>
      <Floor />
      <path d="M32 50 L5 56 M32 50 L59 56" {...FIGURE} />
      <path d="M32 50 L32 34" {...FIGURE} />
      <Head cx={32} cy={27} />
      <path d="M32 36 L23 45 L21 55 M32 36 L41 45 L43 55" {...FIGURE} />
      <CurvedArrow x1={46} y1={14} cx={56} cy={20} x2={54} y2={36} />
    </>
  ),
  // B-stance RDL: hinge on the front leg, back toes as a kickstand, two dumbbells.
  bStanceRdl: (
    <>
      <Floor />
      <Head cx={10} cy={26} />
      <path d="M15 29 L36 32" {...FIGURE} />
      <path d="M36 32 L32 44 L33 57" {...FIGURE} />
      <path d="M36 32 L43 45 L49 55" {...FIGURE} />
      <path d="M18 30 L19 43" {...FIGURE} />
      <path d="M11 45 L18 45 M21 45 L28 45" {...WEIGHT} />
      <Arrow x1={42} y1={28} x2={56} y2={28} />
    </>
  ),
  // Incline press: torso on a 30-degree bench, dumbbells pressed straight up.
  inclinePress: (
    <>
      <Floor />
      <path d="M10 36 L34 48 L46 48 M18 40 L18 58 M42 48 L42 58" {...PROP} />
      <Head cx={13} cy={29} />
      <path d="M18 34 L36 43" {...FIGURE} />
      <path d="M36 43 L48 39 L51 57" {...FIGURE} />
      <path d="M22 35 L24 15" {...FIGURE} />
      <path d="M19 13 L29 13" {...WEIGHT} />
      <Arrow x1={40} y1={30} x2={40} y2={14} />
    </>
  ),
  // Jump squat: airborne, dumbbells at the sides.
  jumpSquat: (
    <>
      <Floor />
      <Head cx={30} cy={8} />
      <path d="M30 14 L30 31" {...FIGURE} />
      <path d="M30 16 L22 30 M30 16 L38 30" {...FIGURE} />
      <path d="M17 32 L26 32 M34 32 L43 32" {...WEIGHT} />
      <path d="M30 31 L25 40 L27 49 M30 31 L35 40 L33 49" {...FIGURE} />
      <Arrow x1={53} y1={50} x2={53} y2={24} />
    </>
  ),
  // Bodyweight single-leg calf raise: heel high, free foot tucked behind.
  singleLegCalfRaise: (
    <>
      <Floor />
      <Head cx={30} cy={8} />
      <path d="M30 14 L30 33" {...FIGURE} />
      <path d="M30 17 L36 26 L43 24" {...FIGURE} />
      <path d="M30 33 L30 50 L36 57" {...FIGURE} />
      <path d="M30 33 L26 43 L17 42" {...FIGURE} />
      <Arrow x1={50} y1={54} x2={50} y2={36} />
    </>
  ),
  // Standing on one leg, free knee up, arms out for balance.
  singleLegStand: (
    <>
      <Floor />
      <Head cx={32} cy={10} />
      <path d="M32 16 L32 36" {...FIGURE} />
      <path d="M12 22 L32 19 L52 22" {...FIGURE} />
      <path d="M32 36 L32 57" {...FIGURE} />
      <path d="M32 36 L44 37 L41 48" {...FIGURE} />
    </>
  ),
  // Two-arm dead hang: straight arms, head below the bar, body long.
  deadHang: (
    <>
      <Bar x1={10} x2={54} />
      <path d="M24 8 L27 22 L37 22 L40 8" {...FIGURE} />
      <Head cx={32} cy={15.5} />
      <path d="M32 22 L32 40" {...FIGURE} />
      <path d="M32 40 L29 57 M32 40 L35 57" {...FIGURE} />
    </>
  ),
  // Hanging knee raise: knees driven up to hip height.
  kneeRaise: (
    <>
      <Bar />
      <Head cx={18} cy={20} />
      <path d="M24 8 L24 23" {...FIGURE} />
      <path d="M23 23 L26 40" {...FIGURE} />
      <path d="M26 40 L39 33 L39 47" {...FIGURE} />
      <Arrow x1={50} y1={46} x2={50} y2={30} />
    </>
  ),
  // Farmer hold: tall posture, heavy dumbbells at the sides.
  farmerHold: (
    <>
      <Floor />
      <Head cx={32} cy={10} />
      <path d="M32 16 L32 37" {...FIGURE} />
      <path d="M24 20 L32 18 L40 20 M24 20 L22 38 M40 20 L42 38" {...FIGURE} />
      <path d="M32 37 L28 57 M32 37 L36 57" {...FIGURE} />
      <path d="M17 39 L27 39 M37 39 L47 39" {...WEIGHT} />
      <path d="M17 35 L17 43 M27 35 L27 43 M37 35 L37 43 M47 35 L47 43" {...WEIGHT} strokeWidth={2.4} />
    </>
  ),
  // Single-leg glute bridge: shoulders down, hips driven up, one leg extended.
  gluteBridge: (
    <>
      <Floor />
      <Head cx={8} cy={51} />
      <path d="M14 54 L32 42" {...FIGURE} />
      <path d="M32 42 L44 40 L46 57" {...FIGURE} />
      <path d="M32 42 L57 34" {...FIGURE} />
      <path d="M14 54 L26 57" {...FIGURE} />
      <Arrow x1={30} y1={56} x2={30} y2={48} />
    </>
  ),
  // Nordic curl negative: kneeling, ankles anchored, straight body lowering forward.
  nordic: (
    <>
      <Floor />
      <path d="M50 50 L58 50" {...PROP} strokeWidth={2.6} />
      <path d="M40 56 L54 56" {...FIGURE} />
      <path d="M40 56 L24 31" {...FIGURE} />
      <Head cx={21} cy={25} />
      <path d="M27 35 L17 41" {...FIGURE} />
      <CurvedArrow x1={34} y1={22} cx={20} cy={14} x2={10} y2={30} />
    </>
  ),
  // Side plank on the forearm, straight line from head to feet.
  sidePlank: (
    <>
      <Floor />
      <Head cx={11} cy={40} />
      <path d="M8 57 L15 57 L15 46" {...FIGURE} />
      <path d="M15 46 L56 56" {...FIGURE} />
      <path d="M17 47 L21 30" {...FIGURE} />
    </>
  ),
  // Russian twist: leaning back, feet up, dumbbell rotated to one side.
  russianTwist: (
    <>
      <Floor />
      <Head cx={22} cy={24} />
      <path d="M25 30 L34 52" {...FIGURE} />
      <path d="M34 52 L46 41 L57 46" {...FIGURE} />
      <path d="M27 35 L39 36" {...FIGURE} />
      <path d="M41 31 L41 41" {...WEIGHT} />
      <CurvedArrow x1={14} y1={44} cx={8} cy={32} x2={14} y2={20} />
    </>
  ),
  // Crow pose: hands planted, knees resting on the upper arms, feet off the floor.
  crow: (
    <>
      <Floor />
      <path d="M30 57 L32 45 L26 38" {...FIGURE} />
      <Head cx={18} cy={42} />
      <path d="M26 38 L41 30" {...FIGURE} />
      <path d="M41 30 L33 43 L47 45" {...FIGURE} />
    </>
  ),
  // Tuck planche: straight arms, shoulders leaning past the hands, knees tucked.
  tuckPlanche: (
    <>
      <Floor />
      <path d="M32 57 L29 42" {...FIGURE} />
      <Head cx={19} cy={40} />
      <path d="M25 42 L44 40" {...FIGURE} />
      <path d="M44 40 L36 49 L47 51" {...FIGURE} />
      <Arrow x1={42} y1={28} x2={26} y2={28} />
    </>
  ),
  // Dumbbell kickback: hinged, upper arm pinned to the side, forearm locked out back.
  kickback: (
    <>
      <Floor />
      <Head cx={12} cy={25} />
      <path d="M18 28 L38 37" {...FIGURE} />
      <path d="M38 37 L36 57 M38 37 L43 57" {...FIGURE} />
      <path d="M20 29 L29 42" {...FIGURE} />
      <path d="M22 30 L32 33 L44 27" {...FIGURE} />
      <path d="M45 22 L45 32" {...WEIGHT} />
      <CurvedArrow x1={34} y1={44} cx={46} cy={44} x2={51} y2={33} />
    </>
  ),
  // Wide grip, head clearly above the bar, belt plate between the legs.
  weightedPull: (
    <>
      <Bar y={16} x1={6} x2={58} />
      <PullTop grip={19} elbow={15} />
      {kneesBentLegs}
      <BeltPlate x={32} y={37} />
    </>
  ),
  // Narrow underhand grip, chin over the bar, belt plate.
  weightedChin: (
    <>
      <Bar y={16} x1={12} x2={52} />
      <PullTop grip={6} elbow={11} />
      {kneesBentLegs}
      <BeltPlate x={32} y={37} />
    </>
  ),
  // One arm straight along the bar, head above the bar by the bent pulling hand.
  archerPull: (
    <>
      <Bar y={16} x1={4} x2={58} />
      <Head cx={41} cy={9} />
      <path d="M8 16 L35 21 L45 21 L51 27 L47 16" {...FIGURE} />
      <path d="M40 14 L39 38" {...FIGURE} />
      <path d="M39 38 L36 56 M39 38 L42 56" {...FIGURE} />
      <Arrow x1={20} y1={46} x2={20} y2={30} />
    </>
  ),
  // One hand on the bar, chin over it; free arm at the side; slow lowering cue.
  oneArmChin: (
    <>
      <Bar y={16} x1={10} x2={54} />
      <Head cx={28} cy={9} />
      <path d="M24 21 L36 21 L41 28 L35 16" {...FIGURE} />
      <path d="M24 21 L21 34" {...FIGURE} />
      <path d="M30 14 L30 38" {...FIGURE} />
      <path d="M30 38 L27 56 M30 38 L33 56" {...FIGURE} />
      <Arrow x1={50} y1={28} x2={50} y2={46} />
    </>
  ),
  // High pull / chest-to-bar: chest at the bar, head and shoulders well above it.
  explosivePull: (
    <>
      <Bar y={27} x1={8} x2={52} />
      <Head cx={32} cy={9} />
      <path d="M16 27 L20 33 L27 19 L37 19 L44 33 L48 27" {...FIGURE} />
      <path d="M32 14 L32 39" {...FIGURE} />
      <path d="M32 39 L29 48 L31 57 M32 39 L35 48 L33 57" {...FIGURE} />
      <Arrow x1={58} y1={54} x2={58} y2={30} />
    </>
  ),
  // Support at the top of a muscle-up: torso fully above the bar, curved path.
  muscleUp: (
    <>
      <Bar y={36} x1={14} x2={54} />
      <Head cx={34} cy={10} />
      <path d="M27 36 L28 21 L40 21 L41 36" {...FIGURE} />
      <path d="M34 15 L34 40" {...FIGURE} />
      <path d="M34 40 L31 49 L33 57 M34 40 L37 49 L35 57" {...FIGURE} />
      <CurvedArrow x1={10} y1={54} cx={6} cy={26} x2={20} y2={14} />
    </>
  ),
  // Bottom of a straight-bar dip: shoulders over the bar, elbows back.
  straightBarDips: (
    <>
      <Bar y={32} x1={10} x2={54} />
      <Head cx={32} cy={11} />
      <path d="M26 32 L21 24 L27 18 L37 18 L43 24 L38 32" {...FIGURE} />
      <path d="M32 16 L32 40" {...FIGURE} />
      <path d="M32 40 L29 49 L31 57 M32 40 L35 49 L33 57" {...FIGURE} />
    </>
  ),
  // Side view: horizontal torso under the bar, knees tucked, rowing up.
  frontLeverRow: (
    <>
      <Bar />
      <Head cx={15} cy={28} />
      <path d="M27 8 L34 18 L23 27" {...FIGURE} />
      <path d="M21 27 L42 27" {...FIGURE} />
      <path d="M42 27 L36 18 L45 15" {...FIGURE} />
      <Arrow x1={32} y1={46} x2={32} y2={34} />
    </>
  ),
  // Hanging from ONE straight arm below the bar, other arm at the side.
  oneArmHang: (
    <>
      <Bar x1={10} x2={54} />
      <path d="M28 8 L29 22" {...FIGURE} />
      <Head cx={36} cy={16} />
      <path d="M29 22 L39 23 L42 35" {...FIGURE} />
      <path d="M34 21 L34 41" {...FIGURE} />
      <path d="M34 41 L31 57 M34 41 L37 57" {...FIGURE} />
      <Arrow x1={20} y1={12} x2={20} y2={23} />
    </>
  ),
  // Bodyweight pull-up at the top: head above the bar, legs hanging.
  pullUp: (
    <>
      <Bar y={16} x1={8} x2={54} />
      <PullTop grip={14} elbow={12} />
      <path d="M32 37 L30 56 M32 37 L34 56" {...FIGURE} />
      <Arrow x1={59} y1={50} x2={59} y2={32} />
    </>
  ),
  // Hanging, straight legs swung up to the bar.
  toesToBar: (
    <>
      <Bar />
      <Head cx={18} cy={20} />
      <path d="M24 8 L24 23" {...FIGURE} />
      <path d="M23 23 L29 40" {...FIGURE} />
      <path d="M29 40 L38 11" {...FIGURE} />
      <CurvedArrow x1={48} y1={44} cx={56} cy={26} x2={45} y2={14} />
    </>
  ),
  // Hanging, legs raised to one side; arc = sweep to the other side.
  windshieldWipers: (
    <>
      <Bar />
      <Head cx={32} cy={15} />
      <path d="M22 8 L27 21 L37 21 L42 8" {...FIGURE} />
      <path d="M32 20 L32 36" {...FIGURE} />
      <path d="M32 36 L50 21" {...FIGURE} />
      <path d="M32 36 L14 21" {...FIGURE} opacity={0.3} />
      <CurvedArrow x1={52} y1={32} cx={32} cy={62} x2={12} y2={32} />
    </>
  ),
  // Body under a low bar, heels on the floor, chest pulled to the bar.
  invertedRow: (
    <>
      <Floor />
      <path d="M28 22 L56 22 M52 22 L52 58" {...PROP} />
      <Head cx={44} cy={33} />
      <path d="M38 34 L33 27 L38 22" {...FIGURE} />
      <path d="M38 34 L8 56" {...FIGURE} />
      <Arrow x1={20} y1={38} x2={20} y2={26} />
    </>
  ),
  weightedDips: (
    <>
      <path d="M8 32 L20 32 M14 32 L14 58 M44 32 L56 32 M50 32 L50 58" {...PROP} />
      <Head cx={32} cy={11} />
      <path d="M18 32 L16 22 L32 17 L48 22 L46 32" {...FIGURE} />
      <path d="M32 16 L32 36" {...FIGURE} />
      <path d="M32 36 L25 50 M32 36 L39 50" {...FIGURE} />
      <BeltPlate x={32} y={36} />
    </>
  ),
  dips: (
    <>
      <path d="M8 32 L20 32 M14 32 L14 58 M44 32 L56 32 M50 32 L50 58" {...PROP} />
      <Head cx={32} cy={11} />
      <path d="M18 32 L16 22 L32 17 L48 22 L46 32" {...FIGURE} />
      <path d="M32 16 L32 37" {...FIGURE} />
      <path d="M32 37 L28 52 M32 37 L36 52" {...FIGURE} />
    </>
  ),
  // Hinged torso, hand + knee on a bench, dumbbell rowed straight up to the hip.
  dumbbellRow: (
    <>
      <Floor />
      <Bench x1={4} x2={34} y={44} />
      <Head cx={6.5} cy={23} />
      {/* Flat back over the bench: hand + knee planted on it, far foot on the floor. */}
      <path d="M12 27 L37 28" {...FIGURE} />
      <path d="M13 27 L11 44" {...FIGURE} />
      <path d="M37 28 L30 44 L21 44" {...FIGURE} />
      <path d="M37 28 L45 43 L47 57" {...FIGURE} />
      {/* Rowing arm at the top: elbow high above the back, dumbbell at the hip. */}
      <path d="M17 27 L27 15 L27 33" {...FIGURE} />
      <path d="M22 35 L32 35" {...WEIGHT} />
      <Arrow x1={55} y1={38} x2={55} y2={16} />
    </>
  ),
  // Hinged forward, dumbbells swept out and up (rear delts).
  rearDeltFly: (
    <>
      <Floor />
      <Head cx={11} cy={23} />
      <path d="M17 27 L38 31" {...FIGURE} />
      <path d="M38 31 L35 44 L37 57 M38 31 L43 44 L42 57" {...FIGURE} />
      <path d="M21 28 L27 16" {...FIGURE} />
      <path d="M21 28 L21 40" {...FIGURE} opacity={0.3} />
      <path d="M25 13 L30 17" {...WEIGHT} />
      <CurvedArrow x1={26} y1={42} cx={34} cy={34} x2={31} y2={22} />
    </>
  ),
  // Standing, elbow pinned to the side, neutral-grip dumbbell curled up.
  hammerCurl: (
    <>
      <Floor />
      <Head cx={28} cy={11} />
      <path d="M28 17 L28 37" {...FIGURE} />
      <path d="M28 37 L23 57 M28 37 L33 57" {...FIGURE} />
      <path d="M28 20 L24 35" {...FIGURE} />
      <path d="M28 20 L30 32 L40 23" {...FIGURE} />
      <path d="M40 17 L40 27" {...WEIGHT} />
      <Arrow x1={52} y1={34} x2={52} y2={20} />
    </>
  ),
  // Seated on an incline bench, elbow locked at 90° with a dumbbell.
  inclineCurl: (
    <>
      <Floor />
      <path d="M22 46 L42 46 M26 46 L26 57 M40 46 L40 57 M22 46 L12 24" {...PROP} />
      <Head cx={13} cy={18} />
      <path d="M24 43 L16 26" {...FIGURE} />
      <path d="M17 28 L19 40 L29 40" {...FIGURE} />
      <path d="M24 43 L37 43 L39 56" {...FIGURE} />
      <path d="M30 36 L30 44" {...WEIGHT} />
    </>
  ),
  // Lying on a flat bench, forearms bending back toward the head.
  skullCrusher: (
    <>
      <path d="M10 41 L46 41 M14 41 L14 57 M42 41 L42 57" {...PROP} />
      <Head cx={12} cy={35} />
      <path d="M18 37 L38 37" {...FIGURE} />
      <path d="M38 37 L48 30 L50 57" {...FIGURE} />
      <path d="M21 37 L23 20 L14 24" {...FIGURE} />
      <path d="M12 20 L15 28" {...WEIGHT} />
      <CurvedArrow x1={28} y1={18} cx={24} cy={10} x2={18} y2={13} />
    </>
  ),
  // Standing, one dumbbell behind the head, elbows pointing up.
  overheadExtension: (
    <>
      <Floor />
      <Head cx={34} cy={16} />
      <path d="M29 22 L29 41" {...FIGURE} />
      <path d="M29 41 L25 57 M29 41 L33 57" {...FIGURE} />
      <path d="M29 23 L26 6 L19 15" {...FIGURE} />
      <path d="M17 12 L17 21" {...WEIGHT} />
      <Arrow x1={47} y1={24} x2={47} y2={8} />
    </>
  ),
  // Legacy cable pushdown (older plans only; the library is home-equipment only).
  tricepsPushdown: (
    <>
      <Floor />
      <path d="M40 4 L48 4 M44 4 L42 34" {...PROP} strokeWidth={1.6} />
      <Head cx={28} cy={10} />
      <path d="M28 16 L28 36" {...FIGURE} />
      <path d="M28 19 L31 29 L41 35" {...FIGURE} />
      <path d="M28 36 L24 57 M28 36 L32 57" {...FIGURE} />
      <Arrow x1={52} y1={24} x2={52} y2={38} />
    </>
  ),
  benchPress: (
    <>
      <path d="M10 41 L46 41 M14 41 L14 57 M42 41 L42 57" {...PROP} />
      <Head cx={12} cy={35} />
      <path d="M18 37 L38 37" {...FIGURE} />
      <path d="M38 37 L48 30 L50 57" {...FIGURE} />
      <path d="M21 37 L21 18" {...FIGURE} />
      <path d="M16 17 L26 17" {...WEIGHT} />
      <Arrow x1={32} y1={30} x2={32} y2={16} />
    </>
  ),
  // Wall HSPU: fully inverted straight body against the wall + vertical press cue.
  hspu: (
    <>
      <Floor />
      <line x1={56} y1={3} x2={56} y2={58} {...PROP} />
      <path d="M38 57 L40 42" {...FIGURE} />
      <Head cx={34} cy={50} />
      <path d="M40 42 L46 24 L52 6" {...FIGURE} />
      <path d="M52 6 L55 5" {...FIGURE} />
      <Arrow x1={20} y1={54} x2={20} y2={30} />
    </>
  ),
  // Chest-to-wall handstand hold: inverted straight line, heels on the wall.
  handstand: (
    <>
      <Floor />
      <line x1={56} y1={3} x2={56} y2={58} {...PROP} />
      <path d="M38 57 L40 42" {...FIGURE} />
      <Head cx={34} cy={50} />
      <path d="M40 42 L46 24 L52 6" {...FIGURE} />
      <path d="M52 6 L55 5" {...FIGURE} />
    </>
  ),
  // Feet on a box, straight legs, hips at a sharp inverted-V peak, head ahead of the hands.
  pikePush: (
    <>
      <Floor />
      <rect x={44} y={38} width={14} height={20} rx={1.5} {...PROP} />
      <path d="M48 38 L31 15 L19 36 L17 57" {...FIGURE} />
      <Head cx={12} cy={44} />
      <Arrow x1={5} y1={50} x2={5} y2={30} />
    </>
  ),
  // Push-up plank with shoulders leaning far past the hands.
  pseudoPlanche: (
    <>
      <Floor />
      <Head cx={13} cy={41} />
      <path d="M19 44 L28 57" {...FIGURE} />
      <path d="M19 44 L38 48 L56 56" {...FIGURE} />
      <Arrow x1={30} y1={32} x2={14} y2={32} />
    </>
  ),
  // Feet on a bench, hands popping off the floor.
  declinePush: (
    <>
      <Floor />
      <path d="M44 34 L58 34 M47 34 L47 58 M56 34 L56 58" {...PROP} />
      <Head cx={12} cy={42} />
      <path d="M48 33 L19 44" {...FIGURE} />
      <path d="M19 44 L17 53" {...FIGURE} />
      <path d="M12 57 L22 57" {...CUE} strokeWidth={1.4} />
      <Arrow x1={30} y1={28} x2={30} y2={16} />
    </>
  ),
  pushUp: (
    <>
      <Floor />
      <Head cx={12} cy={42} />
      <path d="M18 44 L18 57" {...FIGURE} />
      <path d="M18 44 L38 49 L56 56" {...FIGURE} />
    </>
  ),
  // Deep single-leg squat, free leg straight out front, arms forward.
  pistol: (
    <>
      <Floor />
      <Head cx={34} cy={21} />
      <path d="M24 47 L31 27" {...FIGURE} />
      <path d="M30 31 L52 27" {...FIGURE} />
      <path d="M24 47 L40 48 L33 57" {...FIGURE} />
      <path d="M24 47 L57 38" {...FIGURE} />
    </>
  ),
  // Hips back, chest up, one dumbbell held at the chest.
  gobletSquat: (
    <>
      <Floor />
      <Head cx={31} cy={13} />
      <path d="M22 40 L29 19" {...FIGURE} />
      <path d="M28 22 L36 30 L35 23" {...FIGURE} />
      <path d="M38 20 L38 28" {...WEIGHT} />
      <path d="M22 40 L37 41 L35 57" {...FIGURE} />
      <path d="M22 40 L24 56" {...FIGURE} opacity={0.35} />
    </>
  ),
  // Back on the wall, thigh level, other leg held straight out.
  wallSit: (
    <>
      <Floor />
      <line x1={10} y1={6} x2={10} y2={58} {...PROP} />
      <Head cx={16} cy={18} />
      <path d="M15 24 L15 42" {...FIGURE} />
      <path d="M15 42 L34 42 L34 57" {...FIGURE} />
      <path d="M15 42 L52 33" {...FIGURE} />
      <path d="M15 28 L26 35" {...FIGURE} />
    </>
  ),
  // On the edge of a step on one foot, heel rising.
  calfRaise: (
    <>
      <Floor />
      <rect x={16} y={50} width={22} height={8} rx={1} {...PROP} />
      <Head cx={30} cy={9} />
      <path d="M30 15 L30 34" {...FIGURE} />
      <path d="M30 34 L31 46 L34 50" {...FIGURE} />
      <path d="M30 34 L26 43 L20 41" {...FIGURE} />
      <path d="M30 18 L34 30" {...FIGURE} />
      <path d="M35 28 L35 36" {...WEIGHT} />
      <Arrow x1={48} y1={50} x2={48} y2={34} />
    </>
  ),
  // Rear foot on a bench, dumbbells in hand, front knee over the foot.
  bulgarian: (
    <>
      <Floor />
      <path d="M44 40 L58 40 M47 40 L47 58 M56 40 L56 58" {...PROP} />
      <Head cx={29} cy={9} />
      <path d="M29 15 L30 34" {...FIGURE} />
      <path d="M30 34 L21 44 L22 57" {...FIGURE} />
      <path d="M30 34 L34 50 L46 39" {...FIGURE} />
      <path d="M29 18 L32 32" {...FIGURE} />
      <path d="M28 35 L36 35" {...WEIGHT} />
    </>
  ),
  // T-shape hinge on one leg holding a dumbbell.
  singleLegRdl: (
    <>
      <Floor />
      <Head cx={8} cy={30} />
      <path d="M30 57 L30 34" {...FIGURE} />
      <path d="M30 34 L13 32" {...FIGURE} />
      <path d="M30 34 L55 31" {...FIGURE} />
      <path d="M15 33 L16 45" {...FIGURE} />
      <path d="M12 47 L20 47" {...WEIGHT} />
    </>
  ),
  // Standing, arms raised to the sides with dumbbells.
  lateralRaise: (
    <>
      <Floor />
      <Head cx={32} cy={11} />
      <path d="M11 21 L32 18 L53 21" {...FIGURE} />
      <path d="M32 16 L32 37" {...FIGURE} />
      <path d="M32 37 L27 57 M32 37 L37 57" {...FIGURE} />
      <path d="M10 17 L10 25 M54 17 L54 25" {...WEIGHT} />
      <Arrow x1={14} y1={36} x2={14} y2={28} />
      <Arrow x1={50} y1={36} x2={50} y2={28} />
    </>
  ),
  shoulderPress: (
    <>
      <Floor />
      <Head cx={32} cy={13} />
      <path d="M22 6 L18 16 L32 20 L46 16 L42 6" {...FIGURE} />
      <path d="M32 18 L32 38" {...FIGURE} />
      <path d="M32 38 L27 57 M32 38 L37 57" {...FIGURE} />
      <path d="M17 5 L27 5 M37 5 L47 5" {...WEIGHT} />
      <Arrow x1={56} y1={30} x2={56} y2={14} />
    </>
  ),
  squat: (
    <>
      <Floor />
      <Head cx={24} cy={14} />
      <path d="M25 20 L32 38" {...FIGURE} />
      <path d="M32 38 L45 40 L41 57" {...FIGURE} />
      <path d="M26 24 L44 26" {...FIGURE} />
    </>
  ),
  // Seated row, elbow driving back.
  row: (
    <>
      <Floor />
      <path d="M8 46 L28 46 M50 36 L50 52" {...PROP} />
      <Head cx={19} cy={17} />
      <path d="M22 44 L20 24" {...FIGURE} />
      <path d="M22 44 L36 38 L48 46" {...FIGURE} />
      <path d="M20 27 L11 33 L26 35" {...FIGURE} />
      <path d="M26 35 L50 40" {...PROP} strokeWidth={1.4} />
    </>
  ),
  // L-sit on parallettes: straight arms, legs locked out level with the hips.
  lSit: (
    <>
      <Floor />
      <path d="M14 46 L32 46 M17 46 L17 58 M29 46 L29 58" {...PROP} />
      <Head cx={26} cy={18} />
      <path d="M26 23 L27 44" {...FIGURE} />
      <path d="M25 27 L23 46" {...FIGURE} />
      <path d="M27 44 L56 43" {...FIGURE} />
    </>
  ),
  // Forearm plank, straight line heel-to-head, plate on the back.
  plank: (
    <>
      <Floor />
      <Head cx={10} cy={42} />
      <path d="M8 57 L17 57 L17 46" {...FIGURE} />
      <path d="M17 46 L56 56" {...FIGURE} />
      <circle cx={34} cy={44} r={5} fill="#fbbf24" stroke="none" />
      <circle cx={34} cy={44} r={1.5} fill="#1e293b" stroke="none" />
    </>
  ),
  // Hollow body: lower back pressed down, arms and legs off the floor.
  core: (
    <>
      <Floor y={50} />
      <Head cx={13} cy={37} />
      <path d="M18 40 L32 47 L54 37" {...FIGURE} />
      <path d="M18 40 L5 33" {...FIGURE} />
      <Arrow x1={32} y1={36} x2={32} y2={44} />
    </>
  ),
  cardio: (
    <>
      <Floor />
      <Head cx={35} cy={10} />
      <path d="M34 16 L29 35" {...FIGURE} />
      <path d="M33 20 L41 28 L47 22 M33 20 L23 26 L19 34" {...FIGURE} />
      <path d="M29 35 L40 44 L38 57 M29 35 L22 47 L11 46" {...FIGURE} />
      <path d="M4 20 L13 20 M2 28 L11 28" {...CUE} strokeWidth={1.6} />
    </>
  ),
  // Front double-biceps pose for body-composition goals.
  physique: (
    <>
      <Floor />
      <Head cx={32} cy={12} />
      <path d="M32 18 L32 38" {...FIGURE} />
      <path d="M32 21 L20 22 L17 10 M32 21 L44 22 L47 10" {...FIGURE} />
      <circle cx={17} cy={8} r={2.4} fill="currentColor" stroke="none" />
      <circle cx={47} cy={8} r={2.4} fill="currentColor" stroke="none" />
      <path d="M32 38 L26 57 M32 38 L38 57" {...FIGURE} />
    </>
  ),
  // Standing with dumbbells at the sides.
  generic: (
    <>
      <Floor />
      <Head cx={32} cy={11} />
      <path d="M32 17 L32 37" {...FIGURE} />
      <path d="M24 34 L32 20 L40 34" {...FIGURE} />
      <path d="M32 37 L27 57 M32 37 L37 57" {...FIGURE} />
      <path d="M20 37 L28 37 M36 37 L44 37" {...WEIGHT} />
    </>
  ),
}

type Props = {
  /** Exercise name (Hebrew / English); used to pick the figure. */
  name: string
  /** Force a figure instead of matching by name. */
  kind?: ExerciseFigureKind
  /** sm = 44 px, lg = 48 px (library cards), md = 56 px. */
  size?: 'sm' | 'lg' | 'md'
  className?: string
}

const BOX: Record<NonNullable<Props['size']>, string> = {
  sm: 'size-11 rounded-lg',
  lg: 'size-12 rounded-xl',
  md: 'size-14 rounded-xl',
}

/** Rounded dark badge with a stick-figure posture for the exercise. */
export function ExerciseStickmanSvg({ name, kind, size = 'md', className = '' }: Props) {
  const figure = kind ?? exerciseFigureKind(name)
  return (
    <span
      className={`flex ${BOX[size]} shrink-0 items-center justify-center border border-slate-700/60 bg-slate-800 text-white ${className}`}
      title={name}
    >
      <svg viewBox="0 0 64 64" className="size-[88%]" role="img" aria-label={`איור תנועה: ${name}`}>
        {FIGURES[figure]}
      </svg>
    </span>
  )
}
