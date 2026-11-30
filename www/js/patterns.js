/* Breathe Free — breathing pattern library
 * Phase kinds: in (inhale), hold (hold full), out (exhale), rest (hold empty)
 * A pattern has either static `phases` or a `cycle(i)` generator for dynamic patterns.
 */
const PHI = (1 + Math.sqrt(5)) / 2;      // golden ratio ≈ 1.618
const SILVER = 1 + Math.SQRT2;           // silver ratio ≈ 2.414
const r2 = x => Math.round(x * 100) / 100;
const P = (k, d, extra) => Object.assign({ k, d: r2(d) }, extra || {});

const CATEGORIES = [
  { id: 'all', name: 'All' },
  { id: 'calm', name: 'Calm' },
  { id: 'sleep', name: 'Sleep' },
  { id: 'focus', name: 'Focus' },
  { id: 'energy', name: 'Energy' },
  { id: 'pranayama', name: 'Pranayama' },
  { id: 'health', name: 'Health' },
  { id: 'experimental', name: 'Experimental' }
];

const PI_DIGITS = '31415926535897932384626433832795028841971693993751058209749445923078164062862';

// Rapid "pump" breaths used by energising techniques
function pumps(n, first, second) {
  const a = [];
  for (let i = 1; i <= n; i++) {
    a.push(P(first.k, first.d, { label: first.label, quiet: true, big: String(i), to: first.k === 'in' ? 0.82 : 0.55 }));
    a.push(P(second.k, second.d, { label: second.label, quiet: true, big: String(i), to: second.k === 'in' ? 0.82 : 0.55 }));
  }
  return a;
}

const CAUTION_ENERGY = 'Practise seated, on an empty stomach. Skip this if you are pregnant or have high blood pressure, heart disease, epilepsy, a hernia or recent abdominal surgery. Stop if you feel dizzy.';

const PATTERNS = [
  /* ───────────── CALM ───────────── */
  {
    id: 'sigh', name: 'Physiological Sigh', cat: 'calm', sub: '2 + 1 · 6', min: 2, color: '#7dd3fc',
    short: 'The fastest real-time way to calm down.',
    desc: 'Two inhales through the nose followed by one long exhale through the mouth. The second "top-up" sip re-opens tiny collapsed air sacs in the lungs, and the long exhale offloads carbon dioxide efficiently. Your body does this naturally when you sob or before sleep.',
    how: ['Inhale deeply through your nose.', 'Without exhaling, take a second short sip of air to fully top up the lungs.', 'Exhale long and slow through your mouth until empty.', 'Even 1–3 sighs can noticeably lower stress.'],
    benefits: ['Rapid stress relief', 'Slows heart rate', 'Clears built-up CO₂'],
    phases: [P('in', 2.5, { label: 'Inhale (nose)' }), P('in', 1, { label: 'Top-up sip', to: 1.05 }), P('out', 6, { label: 'Long exhale (mouth)' })]
  },
  {
    id: 'coherent', name: 'Coherent Breathing', cat: 'calm', sub: '5.5 · 5.5', min: 10, color: '#5eead4',
    short: 'Resonance breathing at ~5.5 breaths per minute.',
    desc: 'Breathing at roughly 5–6 breaths per minute is where heart rate, blood pressure and breathing rhythms tend to sync up ("resonance"). It is one of the most studied patterns for raising heart-rate variability (HRV) and balancing the nervous system.',
    how: ['Breathe through your nose, softly and silently.', 'Let the belly rise on the inhale and fall on the exhale.', 'Keep the transition between in and out smooth — no pauses.'],
    benefits: ['Raises HRV', 'Balances the nervous system', 'Great daily foundation practice'],
    phases: [P('in', 5.5), P('out', 5.5)]
  },
  {
    id: 'extended', name: 'Extended Exhale', cat: 'calm', sub: '4 · 8', min: 5, color: '#67e8f9',
    short: 'Exhale twice as long as you inhale.',
    desc: 'A longer exhale stimulates the vagus nerve and shifts the body toward its "rest and digest" state. A 1:2 ratio is a classic anxiety-relief tool.',
    how: ['Inhale gently through the nose for 4.', 'Exhale slowly, through the nose or pursed lips, for 8.', 'If 8 feels like a strain, use the pace slider to slow down or speed up.'],
    benefits: ['Calms anxiety', 'Lowers heart rate', 'Easy for beginners'],
    phases: [P('in', 4), P('out', 8)]
  },
  {
    id: 'seven11', name: '7-11 Breathing', cat: 'calm', sub: '7 · 11', min: 5, color: '#a5f3fc',
    short: 'Deep, slow anti-panic breathing.',
    desc: 'A long inhale for 7 and an even longer exhale for 11. Widely used for panic and anxiety because it is almost impossible to stay in fight-or-flight while breathing this slowly.',
    how: ['Breathe in through the nose, filling from the belly up, for 7.', 'Breathe out slowly for 11.', 'Keep shoulders relaxed.'],
    benefits: ['Stops panic spirals', 'Deep relaxation', 'Lowers blood pressure'],
    phases: [P('in', 7), P('out', 11)]
  },

  /* ───────────── SLEEP ───────────── */
  {
    id: 'b478', name: '4-7-8 Relaxing Breath', cat: 'sleep', sub: '4 · 7 · 8', min: 2, color: '#c4b5fd',
    short: 'The classic “breathe yourself to sleep” technique.',
    desc: 'A yogic-inspired pattern popularised by Dr. Andrew Weil. The long hold lets oxygen saturate, and the long whooshing exhale releases tension. Many people use it in bed to fall asleep faster.',
    how: ['Rest the tip of your tongue behind your upper front teeth.', 'Inhale quietly through your nose for 4.', 'Hold your breath for 7.', 'Exhale completely through your mouth with a "whoosh" for 8.', 'Start with 4 cycles and build up over time.'],
    benefits: ['Helps you fall asleep', 'Eases anxiety', 'Reduces cravings and reactivity'],
    caution: 'Lightheadedness is common at first. Begin with 4 cycles.',
    phases: [P('in', 4), P('hold', 7), P('out', 8)]
  },
  {
    id: 'descent', name: 'Sleep Descent', cat: 'sleep', sub: 'gradually slows 4·6 → 6·12', min: 10, color: '#a78bfa', dynamic: true,
    short: 'Breathing that slowly winds down as you drift off.',
    desc: 'Starts at a comfortable rhythm and lengthens each breath slightly, cycle after cycle — mimicking how breathing naturally slows as you fall asleep. Pair it with an ambient sound and let the app guide you down.',
    how: ['Lie down, eyes closed.', 'Follow the voice or tones — no need to watch the screen.', 'Each breath gets a little longer, gently lowering your arousal.'],
    benefits: ['Smooth transition into sleep', 'No counting required', 'Quiets a racing mind'],
    cycle: i => [P('in', Math.min(4 + i * 0.1, 6)), P('out', Math.min(6 + i * 0.3, 12))]
  },
  {
    id: 'moon', name: 'Moon Breath', cat: 'sleep', sub: 'left nostril · 4 · 6', min: 5, color: '#ddd6fe',
    short: 'Left-nostril breathing (Chandra Bhedana) for winding down.',
    desc: 'In yoga tradition the left nostril is associated with the cooling, calming "lunar" energy. Breathing in through the left and out through the right is used before sleep.',
    how: ['Use your right thumb to close the right nostril.', 'Inhale through the LEFT nostril.', 'Close the left with your ring finger, release the right and exhale through the RIGHT.', 'Repeat — always in left, out right.'],
    benefits: ['Calming', 'Cools the body', 'Pre-sleep ritual'],
    phases: [P('in', 4, { label: 'Inhale left', note: 'Right nostril closed' }), P('out', 6, { label: 'Exhale right', note: 'Left nostril closed' })]
  },

  /* ───────────── FOCUS ───────────── */
  {
    id: 'box', name: 'Box Breathing', cat: 'focus', sub: '4 · 4 · 4 · 4', min: 5, color: '#7dd3fc',
    short: 'Used by Navy SEALs, athletes and surgeons.',
    desc: 'Four equal sides: inhale, hold, exhale, hold. The even rhythm and the holds keep your mind occupied and your physiology steady — a go-to for staying calm and sharp under pressure.',
    how: ['Inhale through the nose for 4.', 'Hold with full lungs for 4.', 'Exhale slowly for 4.', 'Hold with empty lungs for 4.', 'Visualise tracing the four sides of a square.'],
    benefits: ['Composure under pressure', 'Sharper focus', 'Steadier heart rate'],
    phases: [P('in', 4), P('hold', 4), P('out', 4), P('rest', 4)]
  },
  {
    id: 'triangle', name: 'Triangle Breathing', cat: 'focus', sub: '4 · 4 · 4', min: 5, color: '#93c5fd',
    short: 'Three equal sides for calm concentration.',
    desc: 'A simpler cousin of box breathing with no empty-lung hold. Great for getting into a focused state before work or study.',
    how: ['Inhale for 4.', 'Hold for 4.', 'Exhale for 4.'],
    benefits: ['Focus', 'Mental clarity', 'Beginner friendly'],
    phases: [P('in', 4), P('hold', 4), P('out', 4)]
  },
  {
    id: 'equal', name: 'Equal Breathing', cat: 'focus', sub: '4 · 4', min: 5, color: '#bae6fd',
    short: 'Sama Vritti — balanced in and out.',
    desc: 'Inhale and exhale for the same count. Simple, grounding, and a perfect way to transition between tasks.',
    how: ['Breathe through the nose.', 'Match the length of every inhale and exhale.', 'Increase the count with the pace slider as you improve.'],
    benefits: ['Grounding', 'Balanced energy', 'Easy anywhere'],
    phases: [P('in', 4), P('out', 4)]
  },
  {
    id: 'tactical', name: 'Pre-Performance Breath', cat: 'focus', sub: '4 · 2 · 6 · 2', min: 3, color: '#60a5fa',
    short: 'Before a game, exam, talk or interview.',
    desc: 'A slightly longer exhale than inhale with short pauses — calms nerves without making you sleepy, keeping you alert and ready to perform.',
    how: ['Inhale for 4.', 'Brief pause for 2.', 'Exhale slowly for 6.', 'Pause empty for 2.'],
    benefits: ['Settles nerves', 'Keeps you alert', 'Improves composure'],
    phases: [P('in', 4), P('hold', 2), P('out', 6), P('rest', 2)]
  },

  /* ───────────── ENERGY ───────────── */
  {
    id: 'kapalabhati', name: 'Kapalabhati', cat: 'energy', sub: '30 pumps · hold · rest', min: 5, color: '#fbbf24',
    short: '“Skull-shining” breath — sharp exhales, passive inhales.',
    desc: 'A cleansing yogic technique: short, forceful exhales driven by snapping the belly in, with passive inhales in between. Each set ends with a deep breath and a gentle hold.',
    how: ['Sit tall. Take a half-breath in.', 'Snap the belly in to push air out through the nose; let the inhale happen on its own.', 'After 30 pumps: inhale deeply, hold, then exhale slowly.', 'Breathe naturally before the next set.'],
    benefits: ['Energising', 'Clears the mind', 'Strengthens the core'],
    caution: CAUTION_ENERGY,
    cycle: () => [P('in', 3, { label: 'Inhale halfway' }), ...pumps(30, { k: 'out', d: 0.45, label: 'Snap out' }, { k: 'in', d: 0.55, label: 'Release' }),
      P('in', 3, { label: 'Inhale deeply' }), P('hold', 15), P('out', 5, { label: 'Slowly exhale' }), P('rest', 15, { label: 'Breathe naturally', to: 0.62 })]
  },
  {
    id: 'bhastrika', name: 'Bhastrika (Bellows)', cat: 'energy', sub: '20 bellows · 4 · 10 · 6', min: 5, color: '#f59e0b',
    short: 'Forceful in AND out — a powerful wake-up.',
    desc: 'Like working a bellows: both the inhale and the exhale are active and strong, roughly one second each. Followed by a deep breath and hold.',
    how: ['Sit tall with a straight spine.', 'Breathe forcefully in and out through the nose, using the diaphragm.', 'After 20 bellows, take a deep breath, hold, and exhale slowly.'],
    benefits: ['Instant energy', 'Warms the body', 'Increases alertness'],
    caution: CAUTION_ENERGY,
    cycle: () => [...pumps(20, { k: 'in', d: 1, label: 'Forceful in' }, { k: 'out', d: 1, label: 'Forceful out' }),
      P('in', 4, { label: 'Inhale deeply' }), P('hold', 10), P('out', 6), P('rest', 10, { label: 'Breathe naturally', to: 0.62 })]
  },
  {
    id: 'fire', name: 'Breath of Fire', cat: 'energy', sub: '40 rapid · 4 · 8 · 6', min: 4, color: '#fb923c',
    short: 'Rapid, rhythmic, equal nasal breaths.',
    desc: 'A Kundalini yoga technique: fast, equal, rhythmic breaths through the nose powered by the navel — about two per second. Lighter than Bhastrika, more continuous than Kapalabhati.',
    how: ['Breathe rapidly through the nose, equal in and out.', 'Pump the navel in on the exhale, release on the inhale.', 'Keep the chest relaxed and still.', 'Finish each set with a deep breath and hold.'],
    benefits: ['Energy boost', 'Mental focus', 'Builds breath control'],
    caution: CAUTION_ENERGY,
    cycle: () => [...pumps(40, { k: 'in', d: 0.4, label: 'In' }, { k: 'out', d: 0.4, label: 'Out' }),
      P('in', 4, { label: 'Inhale deeply' }), P('hold', 8), P('out', 6), P('rest', 10, { label: 'Breathe naturally', to: 0.62 })]
  },
  {
    id: 'sun', name: 'Sun Breath', cat: 'energy', sub: 'right nostril · 4 · 4 · 6', min: 5, color: '#fde047',
    short: 'Right-nostril breathing (Surya Bhedana) to energise.',
    desc: 'The warming, activating counterpart to Moon Breath: inhale through the right nostril, exhale through the left. Traditionally used in the morning or when feeling sluggish.',
    how: ['Close the left nostril with your ring finger.', 'Inhale through the RIGHT nostril.', 'Hold briefly with both closed.', 'Exhale through the LEFT nostril.'],
    benefits: ['Gentle energy', 'Warming', 'Morning practice'],
    phases: [P('in', 4, { label: 'Inhale right', note: 'Left nostril closed' }), P('hold', 4, { note: 'Both nostrils closed' }), P('out', 6, { label: 'Exhale left', note: 'Right nostril closed' })]
  },

  /* ───────────── PRANAYAMA ───────────── */
  {
    id: 'nadi', name: 'Alternate Nostril', cat: 'pranayama', sub: 'Nadi Shodhana · 4 · 4 · 6', min: 5, color: '#f0abfc',
    short: 'Balance both sides of the body and mind.',
    desc: 'Alternating nostrils every breath is one of the most well-known pranayamas. It is calming and balancing, and studies link it to lower blood pressure and improved attention.',
    how: ['Right hand: thumb closes the right nostril, ring finger closes the left.', 'Inhale LEFT → hold → exhale RIGHT.', 'Inhale RIGHT → hold → exhale LEFT.', 'That is one full cycle. Follow the on-screen nostril cues.'],
    benefits: ['Balancing', 'Lowers blood pressure', 'Improves attention'],
    phases: [
      P('in', 4, { label: 'Inhale left', note: 'Close right nostril' }), P('hold', 4, { note: 'Close both' }), P('out', 6, { label: 'Exhale right', note: 'Open right nostril' }),
      P('in', 4, { label: 'Inhale right', note: 'Keep left closed' }), P('hold', 4, { note: 'Close both' }), P('out', 6, { label: 'Exhale left', note: 'Open left nostril' })
    ]
  },
  {
    id: 'ujjayi', name: 'Ujjayi (Ocean Breath)', cat: 'pranayama', sub: '6 · 6', min: 5, color: '#22d3ee',
    short: 'The soft, oceanic breath of yoga practice.',
    desc: 'By gently narrowing the back of the throat, the breath makes a soft ocean-like sound. That sound becomes an anchor for attention and naturally slows the breath.',
    how: ['Breathe through the nose.', 'Slightly constrict the back of the throat, as if fogging a mirror with your mouth closed.', 'Listen to the soft "ocean" sound on both inhale and exhale.'],
    benefits: ['Deep focus', 'Calming', 'Builds internal heat'],
    phases: [P('in', 6), P('out', 6)]
  },
  {
    id: 'bhramari', name: 'Bhramari (Bee Breath)', cat: 'pranayama', sub: '4 · hum 8', min: 5, color: '#fcd34d',
    short: 'Hum like a bee on the exhale.',
    desc: 'Humming on a long exhale creates a vibration that many find instantly soothing. Humming also increases nasal nitric oxide, which helps the airways.',
    how: ['Inhale through the nose.', 'With mouth closed, exhale making a steady "mmmm" humming sound.', 'Optionally close the ears with your thumbs to feel the vibration.'],
    benefits: ['Soothes the mind', 'Relieves tension', 'Boosts nitric oxide'],
    phases: [P('in', 4), P('out', 8, { label: 'Hum out', note: 'Mmmmmm…' })]
  },
  {
    id: 'sitali', name: 'Sitali (Cooling Breath)', cat: 'pranayama', sub: '4 · 2 · 6', min: 4, color: '#a7f3d0',
    short: 'Inhale through a curled tongue to cool down.',
    desc: 'Air drawn over a curled tongue cools as it enters. Traditionally used to reduce heat, frustration and agitation.',
    how: ['Curl your tongue into a tube (or sip air through your teeth if you cannot).', 'Inhale through the mouth/tongue.', 'Close the mouth and hold briefly.', 'Exhale slowly through the nose.'],
    benefits: ['Cools the body', 'Reduces irritability', 'Refreshing'],
    phases: [P('in', 4, { label: 'Inhale (tongue)' }), P('hold', 2), P('out', 6, { label: 'Exhale (nose)' })]
  },

  /* ───────────── HEALTH ───────────── */
  {
    id: 'buteyko', name: 'Reduced Breathing', cat: 'health', sub: 'Buteyko-style · 2 · 3 · 4', min: 5, color: '#86efac',
    short: 'Breathe lighter to build CO₂ tolerance.',
    desc: 'Inspired by the Buteyko method: small, quiet, slow nasal breaths that create a mild "air hunger". Over time this can improve CO₂ tolerance and help with over-breathing. Track progress with the BOLT test in the Train tab.',
    how: ['Breathe only through the nose.', 'Take a smaller, softer breath than you normally would.', 'Relax the exhale and pause.', 'You should feel a light, tolerable air hunger — not stress.'],
    benefits: ['Improves CO₂ tolerance', 'Nasal breathing habit', 'May help over-breathing'],
    phases: [P('in', 2, { label: 'Small breath in' }), P('out', 3, { label: 'Relaxed out' }), P('rest', 4, { label: 'Pause' })]
  },
  {
    id: 'pursed', name: 'Pursed-Lip Breathing', cat: 'health', sub: '2 · 4', min: 5, color: '#4ade80',
    short: 'Easier breathing during exertion.',
    desc: 'Exhaling through pursed lips keeps the airways open longer and makes each breath more effective. Commonly taught for shortness of breath and during exercise.',
    how: ['Inhale through the nose for 2.', 'Purse your lips as if blowing out a candle.', 'Exhale slowly through the lips for 4.'],
    benefits: ['Eases breathlessness', 'Slows breathing rate', 'Helpful during activity'],
    phases: [P('in', 2), P('out', 4, { label: 'Exhale (pursed lips)' })]
  },
  {
    id: 'belly', name: 'Belly Breathing', cat: 'health', sub: '4 · 2 · 6', min: 5, color: '#6ee7b7',
    short: 'Diaphragmatic breathing fundamentals.',
    desc: 'Most stressed people breathe high in the chest. Retraining the diaphragm makes every breath more efficient and is the foundation of all other techniques.',
    how: ['Place one hand on your chest, one on your belly.', 'Inhale so that only the belly hand rises.', 'Pause gently.', 'Exhale and feel the belly fall.'],
    benefits: ['Efficient breathing', 'Core & posture', 'Reduces chest tension'],
    phases: [P('in', 4, { label: 'Belly rises' }), P('hold', 2), P('out', 6, { label: 'Belly falls' })]
  },

  /* ───────────── EXPERIMENTAL ───────────── */
  {
    id: 'golden', name: 'Golden Ratio', cat: 'experimental', sub: 'φ · 3.82 : 6.18', min: 10, color: '#facc15',
    short: 'A 10-second breath split at the golden section.',
    desc: 'A 10-second breath (6 breaths/min, right in the resonance zone) divided by the golden ratio φ ≈ 1.618: the exhale is exactly φ times longer than the inhale. The proportion found in shells, sunflowers and the Parthenon — applied to your breath.',
    how: ['Inhale for 3.82 seconds.', 'Exhale for 6.18 seconds.', 'exhale ÷ inhale = φ, and inhale + exhale = 10 s.'],
    benefits: ['Resonance-zone breathing', 'Naturally longer exhale', 'Mathematically harmonious'],
    phases: [P('in', 10 / (1 + PHI)), P('out', 10 * PHI / (1 + PHI))]
  },
  {
    id: 'goldcascade', name: 'Golden Cascade', cat: 'experimental', sub: 'φ³ · φ² · φ⁴ · φ', min: 8, color: '#eab308',
    short: 'Every phase is a power of the golden ratio.',
    desc: 'Inhale φ³ (4.24 s), hold φ² (2.62 s), exhale φ⁴ (6.85 s), rest φ (1.62 s). Each neighbouring power of φ is the sum of the two below it (φ⁴ = φ³ + φ²), so the phases nest inside each other like a golden spiral.',
    how: ['Inhale 4.24 s', 'Hold 2.62 s', 'Exhale 6.85 s', 'Rest 1.62 s'],
    benefits: ['Novel, non-integer rhythm', 'Breaks autopilot counting', 'Long exhale bias'],
    phases: [P('in', PHI ** 3), P('hold', PHI ** 2), P('out', PHI ** 4), P('rest', PHI)]
  },
  {
    id: 'goldspiral', name: 'Golden Spiral', cat: 'experimental', sub: 'expands & contracts by √φ', min: 10, color: '#fde68a', dynamic: true,
    short: 'Breaths grow along a golden spiral, then return.',
    desc: 'Each breath is √φ times longer than the last (inhale starting at 2 s), with every exhale φ times its inhale. After 8 steps the spiral reaches 5.2 s in / 8.5 s out, then unwinds back. It trains you to stretch and compress your breathing smoothly.',
    how: ['Follow the guide — the rhythm changes every breath.', 'Stay relaxed as the breaths lengthen.', 'Notice the "turn" of the spiral at the longest breath.'],
    benefits: ['Breath flexibility', 'Deep attention', 'Gradual slowing & speeding'],
    cycle: i => { const m = i % 16; const k = m <= 8 ? m : 16 - m; const inn = 2 * Math.pow(PHI, k / 4); return [P('in', inn, { note: `Spiral step ${k}` }), P('out', inn * PHI)]; }
  },
  {
    id: 'fib358', name: 'Fibonacci 3 · 5 · 8', cat: 'experimental', sub: '3 · 5 · 8', min: 5, color: '#fb7185',
    short: 'A Fibonacci twin of 4-7-8.',
    desc: 'Inhale 3, hold 5, exhale 8 — three consecutive Fibonacci numbers, each the sum of the two before. Total 16 s per breath, very close to the famous 4-7-8, but with ratios that converge on φ.',
    how: ['Inhale for 3.', 'Hold for 5.', 'Exhale for 8.'],
    benefits: ['Sleep & relaxation', 'Long exhale', 'Elegant number pattern'],
    phases: [P('in', 3), P('hold', 5), P('out', 8)]
  },
  {
    id: 'fibladder', name: 'Fibonacci Ladder', cat: 'experimental', sub: '2·3 → 3·5 → 5·8 → 8·13 →', min: 8, color: '#f43f5e', dynamic: true,
    short: 'Climb the Fibonacci sequence breath by breath.',
    desc: 'Inhale and exhale are consecutive Fibonacci numbers: 2·3, 3·5, 5·8, 8·13, then back down. As the numbers grow, the exhale/inhale ratio approaches the golden ratio φ. The 8·13 breath is a real challenge — stay soft.',
    how: ['Each breath uses the next pair in the sequence.', 'At 8 in · 13 out the ladder turns around.', 'If 13 is too long, keep exhaling gently as far as is comfortable.'],
    benefits: ['Builds breath capacity', 'Trains adaptability', 'Converges on φ'],
    cycle: i => { const L = [[2, 3], [3, 5], [5, 8], [8, 13], [5, 8], [3, 5]]; const [a, b] = L[i % L.length]; return [P('in', a, { note: `Fibonacci ${a} → ${b}` }), P('out', b, { note: `Fibonacci ${a} → ${b}` })]; }
  },
  {
    id: 'fibsquare', name: 'Fibonacci Square', cat: 'experimental', sub: '5 · 3 · 8 · 2', min: 6, color: '#fda4af',
    short: 'A lopsided box built from Fibonacci numbers.',
    desc: 'Like box breathing, but each side is a different Fibonacci number: inhale 5, hold 3, exhale 8 (= 5 + 3), rest 2. The exhale literally equals the inhale plus the hold.',
    how: ['Inhale 5', 'Hold 3', 'Exhale 8', 'Rest 2'],
    benefits: ['Focus', 'Calm with structure', 'Novel rhythm'],
    phases: [P('in', 5), P('hold', 3), P('out', 8), P('rest', 2)]
  },
  {
    id: 'silver', name: 'Silver Ratio', cat: 'experimental', sub: 'δ · 2.93 : 7.07', min: 10, color: '#cbd5e1',
    short: 'The golden ratio’s lesser-known sibling.',
    desc: 'The silver ratio δ = 1 + √2 ≈ 2.414 (found in A4 paper and octagons). A 10-second breath split so that the exhale is δ times the inhale — an even deeper exhale bias than the golden ratio.',
    how: ['Inhale 2.93 s.', 'Exhale 7.07 s.'],
    benefits: ['Very long exhale', 'Deep relaxation', 'Resonance zone'],
    phases: [P('in', 10 / (1 + SILVER)), P('out', 10 * SILVER / (1 + SILVER))]
  },
  {
    id: 'primes', name: 'Prime Ladder', cat: 'experimental', sub: '2·3 → 3·5 → 5·7 → 7·11', min: 8, color: '#a3e635', dynamic: true,
    short: 'Inhale and exhale on consecutive primes.',
    desc: 'Prime numbers have no regular rhythm — which is exactly why they are interesting to breathe to. Climb 2·3, 3·5, 5·7, 7·11 then descend.',
    how: ['Each breath uses the next pair of primes.', 'Turnaround at 7 in · 11 out.'],
    benefits: ['Breaks autopilot', 'Capacity training', 'Mental engagement'],
    cycle: i => { const L = [[2, 3], [3, 5], [5, 7], [7, 11], [5, 7], [3, 5]]; const [a, b] = L[i % L.length]; return [P('in', a, { note: `Primes ${a} · ${b}` }), P('out', b, { note: `Primes ${a} · ${b}` })]; }
  },
  {
    id: 'pi', name: 'Pi Breathing', cat: 'experimental', sub: '3 · 1 · 4 · 1 · 5 · 9 · 2 · 6…', min: 8, color: '#38bdf8', dynamic: true,
    short: 'Breathe the digits of π. Wild and unpredictable.',
    desc: 'Each phase length is the next digit of π (3.14159265358979…), cycling through inhale → hold → exhale → rest. Zeros are skipped. Since π never repeats, neither does your breath — a true attention workout.',
    how: ['Just follow — you cannot anticipate the next phase.', 'A "1" means a quick phase, a "9" a long one.', 'Stay relaxed when it surprises you.'],
    benefits: ['Present-moment attention', 'Breath flexibility', 'Never the same twice'],
    caution: 'Some combinations (e.g. a 9-second hold) are demanding. Breathe freely whenever you need to.',
    cycle: i => {
      const kinds = ['in', 'hold', 'out', 'rest'], out = [];
      for (let j = 0; j < 4; j++) {
        const idx = (i * 4 + j) % PI_DIGITS.length, dg = +PI_DIGITS[idx];
        if (dg > 0) out.push(P(kinds[j], dg, { note: `π digit #${idx + 1}: ${dg}` }));
      }
      return out.length ? out : [P('in', 3), P('out', 4)];
    }
  },
  {
    id: 'chaos', name: 'Variability Training', cat: 'experimental', sub: 'random 4–7 s', min: 6, color: '#e879f9', dynamic: true,
    short: 'Randomised breaths to build adaptability.',
    desc: 'Healthy systems are not perfectly regular. Each breath picks a random inhale (3.5–5.5 s) and exhale (4.5–7.5 s), keeping you in the slow-breathing zone while preventing autopilot.',
    how: ['Follow each breath as it comes.', 'Notice how quickly you can adapt.'],
    benefits: ['Adaptability', 'Attention', 'Slow-breathing benefits'],
    cycle: () => [P('in', 3.5 + Math.random() * 2), P('out', 4.5 + Math.random() * 3)]
  }
];

// Build a one-off pattern from the custom form (inhale / hold / exhale / hold empty)
function customPattern(c) {
  const ph = [];
  if (c.in > 0) ph.push(P('in', c.in));
  if (c.hold > 0) ph.push(P('hold', c.hold));
  if (c.out > 0) ph.push(P('out', c.out));
  if (c.rest > 0) ph.push(P('rest', c.rest));
  return { id: 'custom', name: 'Custom', color: '#f472b6', phases: ph.length ? ph : [P('in', 4), P('out', 4)] };
}

function getCycle(p, i, tempo) {
  const base = p.cycle ? p.cycle(i) : p.phases;
  if (p.cycle || !tempo || tempo === 1) return base;
  return base.map(ph => Object.assign({}, ph, { d: r2(ph.d * tempo) }));
}
