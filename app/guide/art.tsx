// The drawings of the studio: one small cast of people, drawn in code so they stay sharp, light and in our colours.
// A person stands at the base of the neck (0,0). Arms run from the shoulder through a bend to the hand, in the scene's own units.
const INK = "#14281c", MINT = "#00d579", LEAF = "#0f7a4a", SUN = "#ffd24a", CORAL = "#ff8b66", SKY = "#8fd0f5", LILAC = "#b9a5f0", PAPER = "#fffdf7";
const BACK = { mint: "#c9f2d6", sun: "#ffe9a8", coral: "#ffd3c2", sky: "#d3ecfb", lilac: "#e4dbfb" };
const line = { stroke: INK, strokeWidth: 2.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;

type Pt = [number, number];
type Look = { skin: string; hair: string; cut: "long" | "short" | "bun" | "curly"; shirt: string; glasses?: boolean; beard?: boolean };
const CAST = {
  writer: { skin: "#d99a6c", hair: "#2a1a14", cut: "bun", shirt: SUN, glasses: true },
  presenter: { skin: "#e3ab7f", hair: "#24160f", cut: "long", shirt: CORAL },
  editor: { skin: "#b97848", hair: "#1c1411", cut: "short", shirt: MINT, beard: true },
  designer: { skin: "#c98a5a", hair: "#3a2118", cut: "curly", shirt: LILAC },
  manager: { skin: "#d39365", hair: "#1c1411", cut: "short", shirt: SKY, glasses: true },
} satisfies Record<string, Look>;
type Who = keyof typeof CAST;

const Arm = ({ a, color, skin }: { a: [Pt, Pt, Pt]; color: string; skin: string }) => {
  const d = `M${a[0]} Q${a[1]} ${a[2]}`;
  return <g fill="none" strokeLinecap="round"><path d={d} stroke={INK} strokeWidth="23" /><path d={d} stroke={color} strokeWidth="18" /><circle cx={a[2][0]} cy={a[2][1]} r="10.500" fill={skin} {...line} /></g>;
};

/** `l` and `r` are [bend, hand] from that shoulder. `front` draws the arms over what is passed as children (a laptop, a paper). */
function Person({ who, x, y, s = 1, tilt = 0, mood = "smile", look = 0, l, r, children }: { who: Who; x: number; y: number; s?: number; tilt?: number; mood?: "smile" | "wow" | "hmm" | "grin" | "shut"; look?: number; l?: [Pt, Pt]; r?: [Pt, Pt]; children?: React.ReactNode }) {
  const c: Look = CAST[who];
  const eye = (ex: number) => mood === "shut" ? <path key={ex} d={`M${ex - 4} -34q4 4 8 0`} fill="none" {...line} /> : <circle key={ex} cx={ex + look} cy="-34" r={mood === "wow" ? 3.4 : 2.700} fill={INK} />;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {c.cut === "long" && <path transform={`rotate(${tilt})`} d="M-29-38C-34-74 34-74 29-38 33-12 40 14 31 26 18 34-18 34-31 26-40 14-33-12-29-38Z" fill={c.hair} {...line} />}
      <path d="M-50 130C-52 44-42 14-13 7L13 7C42 14 52 44 50 130Z" fill={c.shirt} {...line} />
      <path d="M-9-14V8Q0 19 9 8V-14" fill={c.skin} {...line} />
      <g transform={`rotate(${tilt})`}>
        {c.cut === "bun" && <circle cx="2" cy="-72" r="13" fill={c.hair} {...line} />}
        {c.cut === "curly" && [[-24, -44], [-19, -60], [-5, -70], [11, -69], [23, -58], [27, -42], [-27, -28], [28, -27]].map(([a, b]) => <circle key={`${a}${b}`} cx={a} cy={b} r="11" fill={c.hair} {...line} />)}
        <circle cx="-24" cy="-32" r="5" fill={c.skin} {...line} /><circle cx="24" cy="-32" r="5" fill={c.skin} {...line} />
        <path d="M-24-38C-24-66 24-66 24-38 25-14 12-5 0-5-12-5-25-14-24-38Z" fill={c.skin} {...line} />
        {c.beard && <path d="M-24-32C-22-24-14-25-9-25Q0-30 9-25C14-25 22-24 24-32 25-10 12-3 0-3S-25-10-24-32Z" fill={c.hair} />}
        {c.cut === "long" && <path d="M-25-34C-30-68 30-68 25-34 18-40 8-48 2-57-4-46-14-38-25-34Z" fill={c.hair} {...line} />}
        {c.cut === "bun" && <path d="M-25-36C-30-68 30-68 25-36 20-47 8-52-2-52-12-52-21-46-25-36Z" fill={c.hair} {...line} />}
        {c.cut === "short" && <path d="M-25-36C-33-62-14-72 2-70 22-72 31-58 25-36 23-44 19-49 14-51 3-46-11-47-18-50-22-46-24-42-25-36Z" fill={c.hair} {...line} />}
        {c.cut === "curly" && <path d="M-24-40C-22-64 22-64 24-40 14-50 4-46-4-50-12-46-18-46-24-40Z" fill={c.hair} />}
        {eye(-9)}{eye(9)}
        {c.glasses && <g fill="none" {...line} strokeWidth="2.200"><circle cx="-9" cy="-34" r="7.500" /><circle cx="9" cy="-34" r="7.500" /><path d="M-1.500-35h3" /></g>}
        {mood === "hmm" ? <path d="M-5-17q5-4 10 0" fill="none" {...line} stroke={c.beard ? PAPER : INK} /> : mood === "wow" ? <ellipse cx="0" cy="-16" rx="4" ry="5.500" fill="#7a2e22" {...line} strokeWidth="2" />
          : mood === "grin" ? <path d="M-9-21Q0-7 9-21Z" fill={PAPER} {...line} strokeWidth="2.200" /> : <path d="M-7-20q7 7 14 0" fill="none" {...line} stroke={c.beard ? PAPER : INK} />}
      </g>
      {children}
      {l && <Arm a={[[-39, 36], l[0], l[1]]} color={c.shirt} skin={c.skin} />}
      {r && <Arm a={[[39, 36], r[0], r[1]]} color={c.shirt} skin={c.skin} />}
    </g>
  );
}

// ---------- things ----------
type At = { x: number; y: number; s?: number; r?: number };
const at = ({ x, y, s = 1, r = 0 }: At) => ({ transform: `translate(${x} ${y}) rotate(${r}) scale(${s})` });
const Desk = ({ y = 216, color = "#e8b57c" }: { y?: number; color?: string }) => <path d={`M-10 ${y}H410V270H-10Z`} fill={color} {...line} />;
const Laptop = ({ children, ...p }: At & { children?: React.ReactNode }) => <g {...at(p)}><rect x="-52" y="-70" width="104" height="70" rx="7" fill={INK} {...line} /><rect x="-46" y="-64" width="92" height="57" rx="3" fill={PAPER} />{children}<path d="M-64 0H64L58 9H-58Z" fill="#c6cfc6" {...line} /></g>;
const LaptopBack = (p: At) => <g {...at(p)}><rect x="-48" y="-62" width="96" height="62" rx="8" fill="#c6cfc6" {...line} /><circle cx="0" cy="-32" r="6" fill={PAPER} {...line} /><path d="M-58 0H58V7H-58Z" fill="#9fab9f" {...line} /></g>;
const Doc = ({ marks = [], ...p }: At & { marks?: string[] }) => <g {...at(p)}><rect x="-28" y="-37" width="56" height="74" rx="5" fill={PAPER} {...line} />{marks.length ? marks.map((m, i) => <rect key={i} x="-20" y={-28 + i * 15} width={i % 2 ? 32 : 40} height="9" rx="3" fill={m} />) : [-24, -13, -2, 9, 20].map((a, i) => <path key={a} d={`M-18 ${a}H${i % 2 ? 8 : 18}`} {...line} strokeWidth="2.200" opacity=".55" />)}</g>;
const Tick = ({ bad, ...p }: At & { bad?: boolean }) => <g {...at(p)}><circle r="17" fill={bad ? "#f0563f" : MINT} {...line} /><path d={bad ? "M-6-6 6 6M6-6-6 6" : "M-7 0-2 6 8-6"} fill="none" stroke={bad ? PAPER : INK} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></g>;
const Folder = ({ color = SUN, ...p }: At & { color?: string }) => <g {...at(p)}><path d="M-46-30q0-8 8-8h22l10 11h44q8 0 8 8V30q0 8-8 8H-38q-8 0-8-8Z" fill={color} {...line} /><path d="M-46-10H46" {...line} /></g>;
const Cam = (p: At) => <g {...at(p)}><path d="M0 22-30 130M0 22 30 130M0 22V124" {...line} strokeWidth="5" /><rect x="-34" y="-24" width="62" height="46" rx="8" fill={INK} {...line} /><path d="M-34-10-56-20V20L-34 10Z" fill="#33473a" {...line} /><circle cx="14" cy="-12" r="4.500" fill="#f0563f" /><rect x="-22" y="-37" width="30" height="13" rx="4" fill="#33473a" {...line} /></g>;
const Bubble = ({ children, w = 76, h = 48, flip, ...p }: At & { w?: number; h?: number; flip?: boolean; children?: React.ReactNode }) => <g {...at(p)}><path d={`M${-w / 2 + 12} ${-h / 2}H${w / 2 - 12}q12 0 12 12V${h / 2 - 12}q0 12-12 12H${flip ? 20 : -2}l${flip ? 4 : -12} 13 ${flip ? -18 : -2}-13H${-w / 2 + 12}q-12 0-12-12V${-h / 2 + 12}q0-12 12-12Z`} fill={PAPER} {...line} />{children}</g>;
const Play = (p: At) => <g {...at(p)}><rect x="-17" y="-12" width="34" height="24" rx="7" fill="#f0563f" {...line} /><path d="M-4-6 7 0-4 6Z" fill={PAPER} /></g>;
const Phones = (p: At) => <g {...at(p)}><path d="M-29-36C-31-78 31-78 29-36" fill="none" stroke={INK} strokeWidth="7" /><rect x="-36" y="-44" width="13" height="25" rx="6" fill={CORAL} {...line} /><rect x="23" y="-44" width="13" height="25" rx="6" fill={CORAL} {...line} /></g>;
const Plant = (p: At) => <g {...at(p)}><path d="M0 0C-4-30-26-34-30-54-10-54 0-34 0-18 2-44 12-62 30-66 32-40 10-30 0 0Z" fill={LEAF} {...line} /><path d="M-17 0H17L12 28H-12Z" fill={CORAL} {...line} /></g>;
const Note = (p: At) => <g {...at(p)}><path d="M-8 16V-18L16-24V10" fill="none" {...line} strokeWidth="4" /><ellipse cx="-14" cy="17" rx="8" ry="6" fill={INK} /><ellipse cx="10" cy="11" rx="8" ry="6" fill={INK} /></g>;
const Wave = ({ n = 9, color = LEAF, ...p }: At & { n?: number; color?: string }) => <g {...at(p)}>{Array.from({ length: n }, (_, i) => { const h = [8, 18, 30, 14, 36, 22, 40, 16, 26, 10, 20][i % 11]; return <path key={i} d={`M${i * 10} ${-h / 2}V${h / 2}`} stroke={color} strokeWidth="5.500" strokeLinecap="round" />; })}</g>;
const Zap = (p: At) => <path {...at(p)} d="M4-26-16 4H-2L-6 26 16-6H2Z" fill={SUN} {...line} />;

// ---------- scenes, 400 by 260 ----------
const jobs: Record<string, React.ReactNode> = {
  writer: <><Plant x={350} y={188} /><Person who="writer" x={200} y={130} tilt={-4} l={[[-74, 84], [-34, 84]]} r={[[74, 84], [34, 84]]} /><LaptopBack x={200} y={222} s={1.15} /><Desk /><Doc x={84} y={196} r={-8} marks={[CORAL, SUN, MINT, SKY]} /><Bubble x={300} y={62} w={92} h={58}><Zap x={0} y={0} s={0.9} /></Bubble></>,
  presenter: <><Cam x={318} y={122} /><Person who="presenter" x={150} y={128} s={1.15} look={2} mood="grin" l={[[-76, 60], [-66, 6]]} r={[[78, 76], [60, 30]]} /><path d="M232 40l18-10M236 62h22M230 84l18 8" {...line} strokeWidth="4" /></>,
  editor: <><Person who="editor" x={130} y={130} look={2} l={[[-70, 90], [-18, 86]]} r={[[60, 96], [66, 78]]}><Phones x={0} y={0} /></Person><Desk /><Laptop x={280} y={214} s={1.55}><rect x="-40" y="-58" width="80" height="26" rx="3" fill={SKY} /><Play x={0} y={-45} s={0.6} /><g><rect x="-40" y="-27" width="34" height="7" rx="2" fill={CORAL} /><rect x="-3" y="-27" width="43" height="7" rx="2" fill={SUN} /><rect x="-40" y="-17" width="56" height="7" rx="2" fill={MINT} /></g></Laptop></>,
  designer: <><rect x="192" y="34" width="180" height="112" rx="10" fill={PAPER} {...line} /><svg x="200" y="42" width="164" height="96" viewBox="0 0 164 96"><rect width="164" height="96" rx="5" fill={SKY} /><Person who="presenter" x={112} y={76} s={0.85} mood="wow" look={-2} /></svg><rect x="210" y="58" width="60" height="16" rx="4" fill={SUN} {...line} /><rect x="210" y="82" width="42" height="16" rx="4" fill={CORAL} {...line} /><Person who="designer" x={104} y={130} look={3} r={[[86, 60], [84, 12]]} l={[[-70, 92], [-20, 88]]} /><Desk /><path d="M186 136l14-14 8 8-14 14-11 3Z" fill={SUN} {...line} /></>,
};
const PARTS = [
  <><Zap x={300} y={88} s={1.9} /><Person who="presenter" x={150} y={150} s={1.3} mood="wow" look={2} l={[[-66, 50], [-52, -2]]} r={[[70, 46], [54, -6]]} /></>,
  <><Person who="manager" x={130} y={150} s={1.25} mood="grin" r={[[80, 70], [78, 24]]} /><g><rect x="246" y="60" width="112" height="136" rx="10" fill={PAPER} {...line} />{[34, 58, 92].map((h, i) => <rect key={h} x={264 + i * 28} y={180 - h} width="20" height={h} rx="4" fill={[SKY, SUN, MINT][i]} {...line} />)}</g></>,
  <>{[0, 1, 2].map((i) => <rect key={i} x={170 + i * 70} y={200 - i * 44} width="72" height={80 + i * 44} fill={[SKY, SUN, MINT][i]} {...line} />)}<Person who="writer" x={96} y={150} s={1.2} look={3} r={[[76, 66], [86, 24]]} /><path d="M356 110V60M356 62l30 10-30 12" fill={CORAL} {...line} /></>,
  <><Person who="editor" x={150} y={150} s={1.3} mood="grin" look={2} r={[[84, 66], [86, 14]]} l={[[-64, 80], [-30, 92]]} /><Bubble x={316} y={84} w={104} h={66} s={1.1}><path d="M0 18C-36-4-18-28 0-11 18-28 36-4 0 18Z" fill="#f0563f" {...line} /></Bubble></>,
];
const four = <>{[CORAL, SUN, MINT, SKY].map((c, i) => <g key={c}><rect x={22 + i * 92} y={30 + (i % 2) * 8} width="80" height="62" rx="9" fill={c} {...line} /><text x={62 + i * 92} y={70 + (i % 2) * 8} textAnchor="middle" fontSize="28" fontWeight="700" fill={INK} fontFamily="var(--font-display)">{i + 1}</text>{i < 3 && <path d={`M${104 + i * 92} 65h8`} {...line} strokeWidth="4" />}</g>)}</>;

const scenes: Record<string, [keyof typeof BACK, React.ReactNode]> = {
  "four-parts": ["sun", <>{four}<Person who="writer" x={200} y={178} look={0} mood="grin" l={[[-84, 40], [-84, -38]]} r={[[84, 40], [84, -38]]} /></>],
  "follow-the-script": ["sky", <>{four}<Person who="editor" x={130} y={178} look={3} r={[[70, 70], [70, 26]]} /><Doc x={238} y={196} s={1.35} r={5} marks={[CORAL, SUN, MINT, SKY]} /></>],
  "videos-that-worked": ["coral", <><rect x="92" y="20" width="216" height="124" rx="12" fill={INK} {...line} /><rect x="100" y="28" width="200" height="108" rx="6" fill={SKY} /><Play x={200} y={82} s={2} /><Person who="designer" x={92} y={206} s={0.95} look={3} mood="wow" /><Person who="writer" x={200} y={214} s={0.95} mood="grin" /><Person who="editor" x={308} y={206} s={0.95} look={-3} mood="grin" r={[[60, 40], [48, -10]]} /></>],
  words: ["lilac", <><Person who="writer" x={120} y={140} s={1.15} mood="grin" look={2} l={[[-66, 84], [-4, 82]]} r={[[66, 84], [22, 82]]}><Doc x={8} y={86} s={1.05} /></Person><Bubble x={296} y={62} w={132} h={58}><Wave x={-45} y={0} n={10} /></Bubble><rect x="238" y="128" width="130" height="92" rx="12" fill={INK} {...line} /><rect x="246" y="136" width="114" height="76" rx="6" fill={SUN} /><rect x="266" y="164" width="74" height="20" rx="5" fill={PAPER} {...line} /></>],
  facts: ["mint", <><Person who="manager" x={126} y={140} s={1.15} look={3} mood="hmm" r={[[88, 62], [104, 36]]} /><Doc x={300} y={132} s={2.1} /><circle cx="272" cy="160" r="34" fill="#ffffffaa" {...line} strokeWidth="6" /><path d="M252 188l-14 18" {...line} strokeWidth="11" /><Tick x={352} y={62} /></>],
  "hand-over": ["mint", <><Person who="writer" x={96} y={140} s={1.1} look={3} mood="grin" l={[[-64, 88], [-20, 92]]} r={[[70, 72], [84, 40]]} /><Person who="manager" x={306} y={140} s={1.1} look={-3} mood="grin" l={[[-70, 72], [-80, 40]]} r={[[64, 88], [20, 92]]} /><Folder x={200} y={178} s={0.95} /><Tick x={200} y={96} s={1.2} /></>],
  "sent-back": ["coral", <><Person who="writer" x={200} y={134} s={1.1} mood="smile" tilt={5} look={-2} l={[[-72, 88], [-50, 70]]} r={[[72, 88], [36, 74]]} /><Desk /><Doc x={132} y={190} s={1.1} r={-6} marks={[MINT, "#f0563f", MINT]} /><path d="M316 130a38 38 0 1 0-12 30M316 130l-20-4M316 130l4-20" fill="none" {...line} strokeWidth="7" /></>],
  "read-then-record": ["sun", <><Cam x={330} y={128} s={0.95} /><Person who="presenter" x={148} y={134} s={1.15} tilt={4} l={[[-74, 84], [-24, 78]]} r={[[74, 84], [26, 78]]}><Doc x={0} y={72} s={1.1} marks={[CORAL, SUN, MINT, SKY]} /></Person></>],
  "before-you-pack-up": ["sky", <><Person who="presenter" x={130} y={138} s={1.15} mood="shut" tilt={-5} l={[[-72, 44], [-38, -24]]} r={[[74, 88], [44, 92]]}><Phones x={0} y={0} /></Person><rect x="226" y="66" width="146" height="100" rx="12" fill={PAPER} {...line} /><Wave x={244} y={116} n={12} /><Tick x={366} y={66} /></>],
  "one-folder": ["coral", <><Person who="presenter" x={92} y={138} s={1.05} look={3} mood="grin" r={[[78, 76], [88, 48]]} /><Folder x={244} y={94} s={1.05} color={SUN} /><Folder x={320} y={176} s={1.05} color={MINT} /><Play x={244} y={100} /><Play x={320} y={182} /></>],
  "note-for-editor": ["lilac", <><Person who="presenter" x={96} y={140} s={1.05} look={3} r={[[70, 60], [82, 22]]} /><Person who="editor" x={310} y={140} s={1.05} look={-3} mood="grin" l={[[-64, 88], [-26, 92]]} /><g transform="translate(206 118) rotate(-5)"><rect x="-32" y="-32" width="64" height="64" rx="4" fill={SUN} {...line} /><path d="M-20-14H20M-20 0H14M-20 14H4" {...line} /></g></>],
  "before-you-start": ["sun", <><Person who="editor" x={118} y={138} s={1.1} look={3} mood="hmm" l={[[-76, 60], [-12, 4]]} r={[[74, 86], [30, 92]]} /><g>{[0, 1, 2].map((i) => <g key={i}><rect x={222} y={34 + i * 62} width="148" height="50" rx="10" fill={PAPER} {...line} />{i === 1 ? <Wave x={238} y={121} n={7} /> : <Play x={256} y={59 + i * 62} />}{i < 2 ? <Tick x={342} y={59 + i * 62} s={0.85} /> : <circle cx="342" cy="183" r="14" fill="none" {...line} strokeDasharray="5 6" />}</g>)}</g></>],
  "on-screen": ["mint", <><rect x="170" y="34" width="200" height="130" rx="14" fill={INK} {...line} /><rect x="180" y="44" width="180" height="110" rx="7" fill={CORAL} /><rect x="206" y="80" width="128" height="36" rx="9" fill={PAPER} {...line} /><path d="M224 98H316" {...line} strokeWidth="7" /><Person who="editor" x={90} y={146} s={1.1} look={3} mood="grin" r={[[76, 60], [80, 6]]} /></>],
  "music-and-rights": ["lilac", <><Person who="editor" x={132} y={140} s={1.15} mood="shut" tilt={6} l={[[-68, 40], [-36, -18]]} r={[[70, 40], [38, -18]]}><Phones x={0} y={0} /></Person><Note x={258} y={74} s={1.2} /><Note x={330} y={54} s={0.8} r={10} /><path d="M304 100l44 16v32c0 28-18 46-44 58-26-12-44-30-44-58v-32Z" fill={MINT} {...line} /><path d="M286 150l13 14 24-28" fill="none" {...line} strokeWidth="7" /></>],
  export: ["sky", <><Person who="editor" x={120} y={140} s={1.1} look={3} mood="grin" r={[[74, 50], [72, -6]]} /><rect x="222" y="110" width="140" height="92" rx="12" fill={PAPER} {...line} /><Play x={292} y={172} s={1.3} /><path d="M292 140V44M264 72l28-28 28 28" fill="none" {...line} strokeWidth="11" /></>],
  "face-and-text": ["coral", <><rect x="150" y="30" width="226" height="134" rx="12" fill={PAPER} {...line} /><svg x="160" y="40" width="206" height="114" viewBox="0 0 206 114"><rect width="206" height="114" fill={MINT} /><Person who="presenter" x={146} y={88} s={1.05} mood="wow" look={-2} /></svg><rect x="174" y="62" width="74" height="26" rx="6" fill={SUN} {...line} /><rect x="174" y="98" width="52" height="26" rx="6" fill={PAPER} {...line} /><Person who="designer" x={76} y={156} s={1.05} look={3} mood="grin" r={[[64, 50], [66, 10]]} /></>],
  "first-work": ["sun", <><Person who="writer" x={84} y={150} look={2} mood="grin" l={[[-60, 30], [-44, -30]]} /><Person who="editor" x={318} y={150} look={-2} mood="grin" r={[[60, 30], [44, -30]]} /><Person who="presenter" x={200} y={140} s={1.12} mood="grin" l={[[-62, 20], [-50, -36]]} r={[[62, 20], [50, -36]]} /><path d="M200 8l7 14 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2Z" fill={MINT} {...line} /></>],
  team: ["mint", <><Person who="manager" x={62} y={146} s={0.95} look={2} /><Person who="designer" x={342} y={146} s={0.95} look={-2} mood="grin" /><Person who="writer" x={132} y={158} s={1.02} mood="grin" /><Person who="editor" x={272} y={158} s={1.02} mood="smile" /><Person who="presenter" x={202} y={150} s={1.18} mood="grin" /></>],
  apply: ["sun", <><Person who="writer" x={116} y={142} s={1.15} look={3} mood="grin" l={[[-72, 26], [-62, -32]]} r={[[74, 78], [88, 46]]} /><Doc x={282} y={138} s={2} r={5} marks={[CORAL, SKY, MINT]} /><Tick x={346} y={66} s={1.1} /></>],
  interview: ["sky", <><Person who="manager" x={104} y={148} s={1.1} look={3} l={[[-66, 86], [-18, 84]]} r={[[70, 76], [52, 40]]} /><Person who="presenter" x={300} y={148} s={1.1} look={-3} mood="grin" l={[[-66, 84], [-28, 82]]} r={[[66, 84], [26, 82]]} /><Desk y={232} /><Bubble x={172} y={46} w={72} h={44}><path d="M-18-6H18M-18 6H6" {...line} /></Bubble><Bubble flip x={240} y={84} w={58} h={38}><circle cx="-12" r="3.500" fill={INK} /><circle r="3.500" fill={INK} /><circle cx="12" r="3.500" fill={INK} /></Bubble></>],
  podium: ["sun", <><Person who="editor" x={88} y={124} s={0.92} look={2} mood="grin" /><Person who="designer" x={312} y={136} s={0.92} look={-2} /><Person who="presenter" x={200} y={92} s={1.02} mood="grin" l={[[-68, 20], [-56, -38]]} r={[[68, 20], [56, -38]]} />{([[30, 180, SKY, 2], [142, 150, MINT, 1], [254, 194, CORAL, 3]] as const).map(([x, y, c, n]) => <g key={n}><rect x={x} y={y} width="114" height="120" rx="8" fill={c} {...line} /><text x={x + 57} y={y + 44} textAnchor="middle" fontSize="34" fontWeight="700" fill={INK} fontFamily="var(--font-display)">{n}</text></g>)}</>],
  plan: ["coral", <><rect x="186" y="30" width="188" height="154" rx="12" fill={PAPER} {...line} /><path d="M249 30V184M312 30V184" {...line} />{([[198, 46, SUN], [198, 92, SKY], [261, 46, MINT], [261, 92, CORAL], [261, 138, LILAC], [324, 46, SKY]] as const).map(([x, y, c]) => <rect key={`${x}${y}`} x={x} y={y} width="39" height="34" rx="5" fill={c} {...line} strokeWidth="2" />)}<Person who="manager" x={100} y={144} s={1.15} look={3} mood="grin" r={[[78, 62], [84, 18]]} /></>],
  phone: ["lilac", <><Person who="editor" x={136} y={140} s={1.15} look={3} mood="grin" l={[[-68, 86], [-18, 88]]} r={[[78, 84], [96, 44]]} /><g transform="translate(282 130) rotate(6)"><rect x="-44" y="-80" width="88" height="160" rx="15" fill={INK} {...line} /><rect x="-37" y="-70" width="74" height="140" rx="9" fill={PAPER} />{[CORAL, SUN, MINT].map((c, i) => <rect key={c} x="-30" y={-56 + i * 38} width="60" height="28" rx="7" fill={c} {...line} strokeWidth="2" />)}</g><circle cx="334" cy="54" r="18" fill="#f0563f" {...line} /><path d="M334 45v10M334 62v.5" stroke={PAPER} strokeWidth="5" strokeLinecap="round" /></>],
  rest: ["mint", <><Plant x={338} y={188} s={1.2} /><Person who="designer" x={180} y={136} s={1.15} mood="shut" tilt={-4} l={[[-68, 88], [-24, 78]]} r={[[68, 88], [24, 78]]}><path d="M-20 54H20V80Q20 92 8 92H-8Q-20 92-20 80Z" fill={PAPER} {...line} /><path d="M-7 46q-5-7 0-13M7 46q-5-7 0-13" fill="none" {...line} strokeWidth="2.200" /></Person><Desk y={240} /></>],
  yes: ["mint", <><Person who="presenter" x={170} y={150} s={1.3} mood="grin" r={[[78, 60], [64, 22]]} /><Tick x={318} y={92} s={2.2} /></>],
  no: ["coral", <><Person who="manager" x={170} y={150} s={1.3} mood="hmm" l={[[-68, 92], [26, 70]]} r={[[68, 92], [-26, 62]]} /><Tick bad x={318} y={92} s={2.2} /></>],
  steps: ["sky", <><Person who="designer" x={130} y={150} s={1.25} look={3} r={[[80, 66], [84, 18]]} />{[0, 1, 2].map((i) => <g key={i}><circle cx="290" cy={62 + i * 66} r="25" fill={[SUN, MINT, CORAL][i]} {...line} /><text x="290" y={72 + i * 66} textAnchor="middle" fontSize="27" fontWeight="700" fill={INK} fontFamily="var(--font-display)">{i + 1}</text></g>)}</>],
};
const jobBack: Record<string, keyof typeof BACK> = { writer: "lilac", presenter: "sky", editor: "coral", designer: "sun" };

/** The drawing for a module (or "part-1" to "part-4", "yes", "no", "steps", "team", "first-work"). `your-job` is drawn for each role. The words beside it say the same, so it has no text of its own. */
export function Art({ name, role = "writer", className }: { name: string; role?: string; className?: string }) {
  const part = /^part-([1-4])$/.exec(name);
  const [bg, body] = part ? [(["coral", "sky", "lilac", "mint"] as const)[+part[1] - 1], PARTS[+part[1] - 1]] : name === "your-job" ? [jobBack[role], jobs[role]] : scenes[name] ?? scenes.team;
  return <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden className={`block w-full ${className ?? ""}`}><rect x="-200" y="-200" width="800" height="660" fill={BACK[bg]} />{body}</svg>;
}

const MARKS: Record<string, [keyof typeof BACK, React.ReactNode]> = {
  writer: ["sun", <Doc key="m" x={0} y={0} marks={[CORAL, SUN, MINT, SKY]} r={-6} />],
  presenter: ["coral", <g key="m" transform="translate(6 6)"><Cam x={0} y={0} s={0.85} /></g>],
  editor: ["sky", <Laptop key="m" x={0} y={30} s={0.85}><Play x={0} y={-36} /></Laptop>],
  designer: ["lilac", <g key="m"><rect x="-40" y="-28" width="80" height="54" rx="7" fill={PAPER} {...line} /><circle cx="-18" cy="-4" r="10" fill={CORAL} {...line} /><path d="M-38 24-6 2 10 14 22 4 38 18V24Z" fill={MINT} {...line} /></g>],
  pm: ["mint", <g key="m"><rect x="-30" y="-36" width="60" height="72" rx="7" fill={PAPER} {...line} />{[-18, 2, 22].map((y) => <g key={y}><circle cx="-16" cy={y} r="5" fill={MINT} {...line} strokeWidth="2" /><path d={`M-3 ${y}H18`} {...line} /></g>)}</g>],
  lead: ["sun", <path key="m" d="M0-36 10-12 36-10 16 7 22 33 0 19-22 33-16 7-36-10-10-12Z" fill={SUN} {...line} />],
  hr: ["coral", <g key="m"><Bubble x={-8} y={-10} w={64} h={42} /><Bubble flip x={18} y={16} w={46} h={32}><path d="M-10 0H10" {...line} /></Bubble></g>],
};
/** The tool of a role, for a card of a real person. Never a drawn face there: it would not look like them. */
export function RoleMark({ role, className }: { role: string; className?: string }) {
  const [bg, body] = MARKS[role === "senior_editor" ? "editor" : role] ?? MARKS.writer;
  return <svg viewBox="-156 -50 312 100" preserveAspectRatio="xMidYMid slice" aria-hidden className={`block w-full ${className ?? ""}`}><rect x="-300" y="-200" width="600" height="400" fill={BACK[bg]} />{body}</svg>;
}
