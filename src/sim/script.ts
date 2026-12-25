import type { Card } from './radio.ts'

/** Every word the story says. A line is one card, or a few when somebody answers; `Quill|text` names the speaker, a bare text continues. */
const line = (...cards: string[]): Card[] => {
  let from: Card['from'] = 'Quill'
  return cards.map(card => {
    const [who, text] = card.split('|') as [string, string | undefined]
    if (text === undefined) return { from, text: who }
    from = who as Card['from']
    return { from, text }
  })
}

/** The story radio of the first lease, by what sets it off. Depth lines are in `DEPTH_LINES`. */
export const LINES = {
  start: line('Morning! Quill, dispatch. You hold lease ten, so you are Ten.'),
  firstOre: line('Tinshell! The Trust pays twenty dollars for it. Nobody knows why.'),
  firstSale: line('Sold! Only four hundred and eighteen thousand to go.'),
  fuel: line('The white mark on your fuel gauge is the way home. Stay on the right side of it.'),
  asFound: line('The drawings do not say who designed the Bell. They say ‘as found’.'),
  iron: line('Iron ahead, wall to wall. It has one door, and something is asleep on it.'),
  reef: line('A reef! All I have is a calendar with a boat on it.'),
  correction: line('Head office says nobody held this plot before you. Please stop reading the scrap metal.'),
  ships: line('No holes in any of the ships? The last one asked me that too. I did not say that.'),
  pell: line('Pell used to whistle on this channel.', 'I have been told to say I never heard of a Pell.'),
  tenPastFive: line('Ten past five, Ten. They stop recording at five.', 'Pell got to the bottom, and I was told to stop answering. So I did.'),
  nineteen: line('I owe them as well. Nineteen years, and it is more than I started with.'),
  letter: line('They sent me your letter of congratulations. There is a price list for water stapled to it.'),
  cup: line('Did you feel that? My cup moved.'),
  champagne: line('Somebody has bought champagne for the office.', 'I am going to leave this channel open and say nothing.'),
  hello: line('Pell|Quill? Is that you breathing?', 'Quill|…Pell?', 'Pell|You could have answered.'),
  corkDoor: line('Pell|That is the last keeper. Behind it there is me, a wheel, and the sea.'),
  corkLetsGo: line('Pell|I asked for a second pair of hands and they sent a drill.', 'They listen to this line. What I know is on the plates.'),
  bellArrives: line('Pell|It is a good Bell. I will try not to hit the window.'),
  bellFirst: line('Pell|You drive better than I did.'),
  bellFew: line('Pell|You read the ones I hung up. The rest I buried.'),
  bellMost: line('Pell|Those are my plates. What is missing is the part that matters.'),
  bellAll: line('Pell|You drive like somebody who has read something.'),
  bellStops: line('Pell|Wait. You read them. All of them.', 'Then we do it properly. I will take the wheel. You have the bell.'),
  bellBeaten: line('Pell|All right. It is your hand on the wheel.', 'Open it under this sky, and it is one summer of waves and then no sea, ever.'),
  thirdWay: line('Pell|There is a third way. It takes two, and the whole tune. It is on the plates.'),
  backWithAll: line('Pell|You went all the way back up for those? Move over.'),
  wheel: line('Whatever you turn, Ten, I will say the line was bad.'),
  openAfterTruce: line('Pell|Oh. I will not fight you twice.'),
  shutAfterTruce: line('Pell|Then we hold it. There is soup.'),
  ringing: line('Pell|Slowly, Ten. It has been asleep a long while.'),
  // Moments. Each plays once, whenever it happens, until Throat Pump opens.
  firstTow: line('Out of fuel! It happens to everyone. It happened to everyone.'),
  firstWreck: line('The Bell is mended. You have been charged for the word ‘mended’.'),
  firstWorm: line('Siltworm. It uses whatever road is there. You made the road.'),
  firstPing: line('On the drawings, the sonar is called ‘the clapper’.'),
  firstRelic: line('I am supposed to ask you to hand that in. There. I have asked.'),
  firstCrab: line('It took what? Theft is for the police. There are no police.'),
  firstJelly: line('They go to the light.'),
  firstShell: line('Head office lists those as extinct.'),
  standingOrder: line('That slip is an order. Bring it all in one load and they pay extra.'),
  firstOrder: line('The chairman is pleased. Nobody has met the chairman.'),
  // Later leases. `{n}` is the number of the lease, `{last}` of the one before it.
  laterOpen: line('Morning, {n}! Quill, dispatch. New basin, same Trust.'),
  laterShut: line('Morning, {n}. There is a sea under you, and somebody sitting on the lid. Be kind to both.'),
  laterRing: line('Ten, it is Quill. Pell found another basin. Fancy a dig?'),
  laterPlates: line('Scrap from the last plot. Head office never throws anything away.'),
  laterReefPump: line('One gate down. Head office has started numbering them.'),
  laterKeelPump: line('I have hung a boat next to the calendar with the boat on it.'),
  laterBrinePump: line('Ten past five. Nothing secret today. I just like how it feels.'),
  laterThroatPump: line('I will be on the line this time. All the way down.'),
  oldBellWired: line('That is your old Bell. Head office works it by wire now.'),
  oldBellHeld: line('That is {last}, holding the wheel. {last} never said a word to me either.'),
  laterWheel: line('You know what it is this time. So do I.'),
  pellHasRadio: line('Pell has the radio. Pell is whistling at head office.'),
  quillAtWheel: line('I have now seen a reef. Which way does it turn?'),
  laterRinging: line('Slowly, please. I have never woken anything bigger than a kettle.'),
} satisfies Record<string, Card[]>
export type LineId = keyof typeof LINES

/** First lease only: said the first time the Bell gets this deep, if landing on the pump above has not said it already. A line still waiting when its place's keeper falls is never spoken. */
export const DEPTH_LINES: readonly { at: number; line: LineId }[] = [
  { at: 10, line: 'fuel' }, { at: 22, line: 'asFound' }, { at: 30, line: 'iron' },
  { at: 52, line: 'reef' }, { at: 72, line: 'correction' },
  { at: 97, line: 'ships' }, { at: 118, line: 'pell' },
  { at: 140, line: 'tenPastFive' }, { at: 150, line: 'nineteen' }, { at: 172, line: 'letter' }, { at: 180, line: 'cup' },
  { at: 192, line: 'champagne' }, { at: 204, line: 'hello' },
]

export const DOCK_NAMES = ['Low Water Dock', 'Reef Pump', 'Keel Pump', 'Brine Pump', 'Throat Pump', 'Last Pump'] as const

/** Pell's plates, counted from 0. Even ones are buried, odd ones hang on the pump behind each keeper. */
export const PLATES = [
  { day: 'PELL, LEASE 9. DAY 1.', text: 'Scratching this on scrap, because the Trust reads the log. There is an odd mark cut in the rock here. Copied it on the back.' },
  { day: 'DAY 12.', text: 'Met the thing on the door. It did not chase me. It saw me out, then sat back down on the hatch. I had a dog like that.' },
  { day: 'DAY 31.', text: 'A reef, on Mars. Every shell lies the same way round, pointing down. One pull did that, all in one day.' },
  { day: 'DAY 44.', text: 'Asked Quill what became of Eight. “The Trust has never lost a leaseholder.” I said, lost, or mentioned?' },
  { day: 'DAY 90.', text: 'Found a ship. No hole in her anywhere. Cups on their hooks, helm lashed straight down. Nobody sank her. She was steered.' },
  { day: 'DAY 103.', text: 'Read their pictures all night. The sky was drinking the sea. The Tidewrights did not lose it. They put it away.' },
  { day: 'DAY 160.', text: 'It is all one machine. Five lids, and the beasts are the latches. The Bell is a copy of one of theirs. They think I have come to ring. Then they see the drill.' },
  { day: 'DAY 171.', text: 'Found a survey stake with the Trust’s stamp, older than Lease 1. Five depths on it: 40, 86, 134, 186, 236. The doors. They always knew.' },
  { day: 'DAY 200 OR SO.', text: 'Thrown open under this sky, it is one summer of waves and then nothing, for ever. It wants letting up slowly. It wants ringing.' },
  { day: 'NO DAY.', text: 'Tenth mark. That is the whole tune. It takes two: one on the wheel, one on the Bell. I asked Quill. Nobody answered. So I am going in, and I will hold the door.' },
] as const

/** The tune on the plates: D F G A G, F G D C D. Semitones from D. */
export const TUNE = [0, 3, 5, 7, 5, 3, 5, 0, -2, 0] as const

export type EndingId = 'open' | 'shut' | 'ring'
type Clauses = readonly [string, string, string, string, string]
const TEN: Clauses = [
  'You owe the Trust $418,306.',
  'You get one plot, one diving bell and one radio.',
  'What you find in the ground is yours. We are the only buyer.',
  'Open the bottom of the plot, and your debt is void.',
  'The plot is dry. If it is not, tell us first.',
]
/** The form that opens every lease, by the ending the last one had. */
export const FORMS: Record<EndingId | 'first', { title: string; clauses: Clauses }> = {
  first: { title: 'LEASE No. 10', clauses: TEN },
  open: { title: 'LEASE No. {no}', clauses: ['You owe the Trust $418,306. It is a popular figure.', TEN[1], TEN[2], TEN[3], 'The plot is dry. They are all dry. Please stop asking.'] },
  shut: { title: 'LEASE No. {no}', clauses: ['You owe the Trust $418,306. It is a popular figure.', TEN[1], TEN[2], TEN[3], 'The plot is dry. They are all dry. Please stop asking.'] },
  ring: { title: 'LEASE No. 10, RENEWED', clauses: [
    'You owe the Trust nothing. This is being looked into.',
    'You get one plot, one diving bell and one radio. We could not find the form for refusing.',
    TEN[2],
    'Please do not open the bottom of the plot.',
    'The plot is dry. So was the last one.',
  ] },
}

export const CHOICES: Record<EndingId, { name: string; text: string }> = {
  open: { name: 'Open it', text: 'Your debt is void.' },
  shut: { name: 'Shut it', text: 'Stay, and hold it.' },
  ring: { name: 'Ring it up', text: 'With Pell.' },
}

/** `text` is shown a paragraph at a time while the camera climbs, from the seconds in `at` where the pictures have to match; `later` and `laterQuill` replace it and Quill's last word from the second lease on. */
export const ENDINGS: Record<EndingId, { title: string; text: readonly string[]; at?: readonly number[]; later: string; quill: string; laterQuill: string }> = {
  open: {
    title: 'Paid in Full',
    text: [
      'You turn the wheel all the way. The sea comes up your own shaft, warm and in a hurry.',
      'Clause 3 covers what is in the ground. By noon it is not in the ground. The Trust sells it by the litre.',
      'Pell came up with it, and watches from the dock without a word.',
      'It lasts one summer. The sky was always going to win.',
      'Your debt is void. So is the plot.',
    ],
    at: [5, 14, 25.5, 30.5, 34],
    later: 'It is blue again. It lasts one summer again.',
    quill: 'It was blue, Ten. Nobody told me it would be blue.',
    laterQuill: 'It is still blue. I had been wondering.',
  },
  shut: {
    title: 'Held in Trust',
    text: [
      'You and Pell put your shoulders to it, and the sea door goes home.',
      'One by one, the keepers sit back down on their doors. All but the oldest. You two are the cork now.',
      'Head office records the plot as dry.',
      'It is not a bad life. There is soup, and somebody to talk to.',
    ],
    later: 'You sit down in front of the door. Every evening Quill reads you the weather. There is never any weather.',
    quill: 'Dry as a bone, I told them. I was wonderful.',
    laterQuill: 'Still dry, I told them. They have stopped asking.',
  },
  ring: {
    title: 'High Water',
    text: [
      'One tooth, one note, ten times over, and the sea wakes up. It climbs a fathom a day.',
      'It fills your tunnels and stops under the dock. The sky never gets a drop.',
      'The keepers wake up wet, one by one, and remember how to swim.',
      'Every debtor in the basin wakes up with a well. Clause 4 is quite clear about the debt.',
    ],
    later: 'Quill takes the wheel. You ring. Another sea climbs a fathom a day, and stops politely under a dock.',
    quill: 'Ten? Pell? My kettle is full. I did not fill it.',
    laterQuill: 'So that is which way it turns.',
  },
}

/** Fine print: each later lease adds one line, and each line pays 15% more for ore. */
export const FINE_PRINT = {
  restless: { name: 'Restless plot', text: 'Creatures wake from twice as far.' },
  heavy: { name: 'Heavy air', text: 'Hull ratings are 20 fathoms shallower.' },
  loose: { name: 'Loose ground', text: 'Three times the loose dust.' },
  early: { name: 'Early risers', text: 'Keepers’ warnings are a fifth shorter.' },
  breath: { name: 'Long breath', text: 'The Throat’s breath is felt in every place.' },
} as const
export type FinePrintId = keyof typeof FINE_PRINT
