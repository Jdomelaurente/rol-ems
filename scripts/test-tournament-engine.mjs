/**
 * Master Tournament Engine, Permissions & Optimization Verification Suite
 * Run with: node scripts/test-tournament-engine.mjs
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import ts from 'typescript'

const require = createRequire(import.meta.url)
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rol-tourn-test-'))
let dataMod
let engineMod
try {
  fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ type: 'commonjs' }), 'utf8')
  for (const rel of ['lib/data.ts', 'lib/tournament-engine.ts']) {
    const src = fs.readFileSync(path.resolve(rel), 'utf8')
    const out = ts.transpileModule(src, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
        resolveJsonModule: true,
      },
    })
    fs.writeFileSync(path.join(tmpDir, path.basename(rel, '.ts') + '.js'), out.outputText, 'utf8')
  }
  dataMod = require(path.join(tmpDir, 'data.js'))
  engineMod = require(path.join(tmpDir, 'tournament-engine.js'))
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true })
}

const {
  OFFICIAL_6_DIVISIONS,
  TOURNAMENT_MAIN_CATEGORIES,
} = dataMod
const {
  DEFAULT_SCORING_RULES,
  normalizeSingleTournamentLevel,
  resolveLevelParts,
  validatePairForTournamentLevel,
  validateFixedPairRegistration,
  runDivisionAssignmentRoulette,
  generateSequentialBracketBoxes,
  generateSeededSnakeBracketBoxes,
  runBracketBoxAssignmentRoulette,
  generateRoundRobinMatchesForBox,
  validateMatchScore,
  computeBracketStandings,
  suggestStartingRound,
  generateQualifierSlotsFromStandings,
  generatePresetKnockoutBlueprint,
  validateKnockoutBlueprint,
  findDownstreamKnockoutDependencies,
  propagateKnockoutResult,
  generateKnockoutRoundFromQualifiers,
} = engineMod

let passed = 0
let failed = 0

function test(name, fn) {
  try {
    fn()
    console.log(`\x1b[32m✔ PASS\x1b[0m: ${name}`)
    passed++
  } catch (err) {
    console.error(`\x1b[31m✘ FAIL\x1b[0m: ${name} -> ${err.message}`)
    failed++
  }
}

console.log('===========================================================================')
console.log('TOURNAMENT ENGINE, ROUND-ROBIN, STANDINGS, TIE-BREAK & SECURITY TEST SUITE')
console.log('===========================================================================')

// 1. Categories & 6 Divisions
test('Defines exact 3 main categories and 6 official divisions', () => {
  assert.deepEqual([...TOURNAMENT_MAIN_CATEGORIES], ['Beginner', 'Novice', 'Intermediate'])
  assert.deepEqual([...OFFICIAL_6_DIVISIONS], [
    'Low Beginner',
    'High Beginner',
    'Low Novice',
    'High Novice',
    'Low Intermediate',
    'High Intermediate',
  ])
})

function buildSamplePairs(count, category = 'Beginner', division = null) {
  const list = []
  for (let i = 1; i <= count; i++) {
    const p1 = `Player ${i}A`
    const p2 = `Player ${i}B`
    const check = validateFixedPairRegistration(list, p1, p2)
    assert.equal(check.valid, true)
    list.push({
      id: `pair-${i}`,
      tournamentId: 't-test',
      player1: p1,
      player2: p2,
      category,
      division,
      divisionKey: division ? `${division} ${category}` : null,
      divisionSource: division ? 'manual' : 'roulette',
      divisionLocked: Boolean(division),
      status: 'active',
    })
  }
  return list
}

// 2. Fixed Pair Validation
test('Fixed Pair validation registers 4, 8, 16 pairs and prevents duplicates or player double-booking', () => {
  const pairs16 = buildSamplePairs(16)
  assert.equal(pairs16.length, 16)

  assert.equal(validateFixedPairRegistration(pairs16, 'Alex', 'alex').valid, false)
  assert.equal(validateFixedPairRegistration(pairs16, 'Player 1B', 'Player 1A').valid, false)
  assert.equal(validateFixedPairRegistration(pairs16, 'Player 3A', 'Fresh Player').valid, false)
  assert.equal(validateFixedPairRegistration(pairs16, 'Player 3A', 'Player 3B', 'pair-3').valid, true)
})

// 3. Stage 1: Division Assignment Roulette
test('Division Roulette assigns unassigned fixed pairs to Low/High while preserving manual locked pairs', () => {
  const pairs = buildSamplePairs(8, 'Beginner', null)
  pairs[0].division = 'High'
  pairs[0].divisionKey = 'High Beginner'
  pairs[0].divisionSource = 'manual'
  pairs[0].divisionLocked = true

  pairs[1].division = 'Low'
  pairs[1].divisionKey = 'Low Beginner'
  pairs[1].divisionSource = 'manual'
  pairs[1].divisionLocked = true

  const res = runDivisionAssignmentRoulette(pairs, 'Beginner')
  assert.equal(res.skippedManualCount, 2)
  assert.equal(res.assignments.length, 6)
  const assignedIds = new Set(res.assignments.map((a) => a.pairId))
  assert.equal(assignedIds.has('pair-1'), false)
  assert.equal(assignedIds.has('pair-2'), false)
  assert.equal(assignedIds.size, 6)
  res.assignments.forEach((a) => {
    assert.ok(a.divisionKey === 'Low Beginner' || a.divisionKey === 'High Beginner')
    assert.ok(a.player1 && a.player2)
  })
})

// 4. Stage 2: Bracket Box Roulette
test('Bracket Box Roulette distributes 8 pairs into Bracket A & B (4 each) and 16 pairs into A..D with zero duplicates', () => {
  const pairs8 = buildSamplePairs(8, 'Novice', 'Low')
  const res8 = runBracketBoxAssignmentRoulette('t-test', pairs8, 'Low Novice', 4, 2)
  assert.equal(res8.boxes.length, 2)
  assert.deepEqual(res8.boxes.map((b) => b.name), ['Bracket A', 'Bracket B'])
  assert.equal(res8.boxes[0].pairIds.length, 4)
  assert.equal(res8.boxes[1].pairIds.length, 4)
  assert.equal(new Set(res8.boxes.flatMap((b) => b.pairIds)).size, 8)

  const pairs16 = buildSamplePairs(16, 'Intermediate', 'High')
  const res16 = runBracketBoxAssignmentRoulette('t-test', pairs16, 'High Intermediate', 4, 2)
  assert.equal(res16.boxes.length, 4)
  assert.deepEqual(res16.boxes.map((b) => b.label), ['A', 'B', 'C', 'D'])
  assert.equal(new Set(res16.boxes.flatMap((b) => b.pairIds)).size, 16)
})

// 5. Round-Robin Match Formula n*(n-1)/2 + Odd BYEs
test('Round-Robin generator produces exact n*(n-1)/2 unique matches for n=2,3,4,5,6 and handles BYEs cleanly', () => {
  const sizes = [2, 3, 4, 5, 6]
  for (const n of sizes) {
    const pairs = buildSamplePairs(n, 'Beginner', 'Low')
    const pairsMap = new Map(pairs.map((p) => [p.id, p]))
    const box = {
      id: `box-${n}`,
      tournamentId: 't-test',
      divisionKey: 'Low Beginner',
      label: 'A',
      name: 'Bracket A',
      pairIds: pairs.map((p) => p.id),
      maxPairs: n,
      qualifiersCount: 2,
      locked: true,
    }
    const matches = generateRoundRobinMatchesForBox('t-test', 'Low Beginner', box, pairsMap, '2026-12-10', 1)
    const realMatches = matches.filter((m) => !m.isBye)
    const expectedCount = (n * (n - 1)) / 2
    assert.equal(realMatches.length, expectedCount)

    const encounterKeys = new Set()
    for (const m of realMatches) {
      assert.notEqual(m.pair1Id, m.pair2Id)
      const pairKey = [m.pair1Id, m.pair2Id].sort().join('::')
      assert.equal(encounterKeys.has(pairKey), false)
      encounterKeys.add(pairKey)
    }

    if (n % 2 === 1) {
      assert.equal(matches.filter((m) => m.isBye).length, n)
    }
  }
})

// 6. Score Validation
test('Score validation rejects negative/invalid numbers, ties when disallowed, and sub-threshold scores', () => {
  assert.equal(validateMatchScore(11, 7, DEFAULT_SCORING_RULES).valid, true)
  assert.equal(validateMatchScore(12, 10, DEFAULT_SCORING_RULES).valid, true)
  assert.equal(validateMatchScore(11, 11, DEFAULT_SCORING_RULES).valid, false)
  assert.equal(validateMatchScore(11, 10, DEFAULT_SCORING_RULES).valid, false)
  assert.equal(validateMatchScore(9, 5, DEFAULT_SCORING_RULES).valid, false)
  assert.equal(validateMatchScore(-1, 11, DEFAULT_SCORING_RULES).valid, false)
  assert.equal(validateMatchScore(11.5, 9, DEFAULT_SCORING_RULES).valid, false)
})

// 7. Automatic Standings, Score Edits & Tie-Breaking
test('Standings calculate 3W/0L points, Diff, PF/PA, recalculate after score edits, and follow exact tie-breakers', () => {
  const pairs = buildSamplePairs(4, 'Beginner', 'Low')
  const pairsMap = new Map(pairs.map((p) => [p.id, p]))
  const box = {
    id: 'box-a',
    tournamentId: 't-test',
    divisionKey: 'Low Beginner',
    label: 'A',
    name: 'Bracket A',
    pairIds: pairs.map((p) => p.id),
    maxPairs: 4,
    qualifiersCount: 2,
    locked: true,
  }

  const matches = generateRoundRobinMatchesForBox('t-test', 'Low Beginner', box, pairsMap, '2026-12-10', 1)

  const scoreGame = (idA, idB, sA, sB) => {
    const m = matches.find(
      (x) => (x.pair1Id === idA && x.pair2Id === idB) || (x.pair1Id === idB && x.pair2Id === idA)
    )
    assert.ok(m)
    if (m.pair1Id === idA) {
      m.score1 = sA
      m.score2 = sB
      m.winnerPairId = sA > sB ? idA : idB
    } else {
      m.score1 = sB
      m.score2 = sA
      m.winnerPairId = sA > sB ? idA : idB
    }
    m.winner = m.winnerPairId === m.pair1Id ? m.team1 : m.team2
    m.status = 'completed'
  }

  scoreGame('pair-1', 'pair-2', 11, 9)
  scoreGame('pair-1', 'pair-3', 11, 5)
  scoreGame('pair-1', 'pair-4', 5, 11)
  scoreGame('pair-2', 'pair-3', 11, 2)
  scoreGame('pair-2', 'pair-4', 11, 2)
  scoreGame('pair-3', 'pair-4', 11, 7)

  const standings = computeBracketStandings(box, pairsMap, matches, DEFAULT_SCORING_RULES)
  assert.equal(standings[0].pairId, 'pair-1')
  assert.equal(standings[1].pairId, 'pair-2')
  assert.equal(standings[0].standingPoints, 6)
  assert.equal(standings[1].standingPoints, 6)
  assert.equal(standings[0].qualified, true)
  assert.equal(standings[1].qualified, true)
  assert.equal(standings[2].qualified, false)
  assert.equal(standings[3].qualified, false)

  scoreGame('pair-1', 'pair-2', 8, 11)
  const recalculated = computeBracketStandings(box, pairsMap, matches, DEFAULT_SCORING_RULES)
  assert.equal(recalculated[0].pairId, 'pair-2')
  assert.equal(recalculated[1].pairId, 'pair-1')
})

// 8. Qualification & Knockout Round Progression
test('Qualification advances ONLY top 2 per bracket box into Semifinals and Finals without eliminated pairs', () => {
  const pairs = buildSamplePairs(8, 'Beginner', 'Low')
  const pairsMap = new Map(pairs.map((p) => [p.id, p]))
  const boxes = [
    {
      id: 'box-A',
      tournamentId: 't-test',
      divisionKey: 'Low Beginner',
      label: 'A',
      name: 'Bracket A',
      pairIds: ['pair-1', 'pair-2', 'pair-3', 'pair-4'],
      maxPairs: 4,
      qualifiersCount: 2,
      locked: true,
    },
    {
      id: 'box-B',
      tournamentId: 't-test',
      divisionKey: 'Low Beginner',
      label: 'B',
      name: 'Bracket B',
      pairIds: ['pair-5', 'pair-6', 'pair-7', 'pair-8'],
      maxPairs: 4,
      qualifiersCount: 2,
      locked: true,
    },
  ]

  const allMatches = [
    ...generateRoundRobinMatchesForBox('t-test', 'Low Beginner', boxes[0], pairsMap, '2026-12-10', 1),
    ...generateRoundRobinMatchesForBox('t-test', 'Low Beginner', boxes[1], pairsMap, '2026-12-10', 7),
  ]

  allMatches.forEach((m) => {
    const id1Num = parseInt(m.pair1Id.split('-')[1], 10)
    const id2Num = parseInt(m.pair2Id.split('-')[1], 10)
    if (id1Num < id2Num) {
      m.score1 = 11
      m.score2 = 5
      m.winnerPairId = m.pair1Id
      m.winner = m.team1
    } else {
      m.score1 = 5
      m.score2 = 11
      m.winnerPairId = m.pair2Id
      m.winner = m.team2
    }
    m.status = 'completed'
  })

  const ko = generateKnockoutRoundFromQualifiers(
    't-test',
    'Low Beginner',
    boxes,
    pairsMap,
    allMatches,
    DEFAULT_SCORING_RULES,
    '2026-12-10'
  )

  assert.equal(ko.error, undefined)
  assert.equal(ko.qualifiedPairs.length, 4)
  const qIds = new Set(ko.qualifiedPairs.map((q) => q.pairId))
  assert.deepEqual([...qIds].sort(), ['pair-1', 'pair-2', 'pair-5', 'pair-6'])
  assert.equal(qIds.has('pair-3'), false)
  assert.equal(qIds.has('pair-4'), false)
  assert.equal(qIds.has('pair-7'), false)
  assert.equal(qIds.has('pair-8'), false)

  const sf = ko.matches.filter((m) => m.round === 'SF')
  const fin = ko.matches.filter((m) => m.round === 'Final')
  assert.equal(sf.length, 2)
  assert.equal(fin.length, 1)
  assert.equal(sf[0].pair1Id, 'pair-1')
  assert.equal(sf[0].pair2Id, 'pair-6')
  assert.equal(sf[1].pair1Id, 'pair-5')
  assert.equal(sf[1].pair2Id, 'pair-2')
})

// 9. Strict Permission & Security Verification
test('User Tournament & Bracket views contain zero registration, score editing, or shuffle controls', () => {
  const userFiles = [
    'app/pickleball/tournaments/page.tsx',
    'app/pickleball/tournaments/[id]/page.tsx',
    'app/pickleball/tournaments/bracket/page.tsx',
    'app/tournaments/page.tsx',
    'app/tournaments/[id]/page.tsx',
    'app/tournaments/bracket/page.tsx',
  ]
  for (const file of userFiles) {
    const src = fs.readFileSync(file, 'utf8')
    assert.equal(src.includes('addPairToTournament'), false)
    assert.equal(src.includes('updateMatchScore'), false)
    assert.equal(src.includes('registerClubTeam'), false)
    assert.equal(src.includes('Bracket Editor'), false)
  }
})

test('Umpire page (/umpire/[id]) and Backend API routes strictly enforce Admin session authorization', () => {
  const umpireSrc = fs.readFileSync('app/umpire/[id]/page.tsx', 'utf8')
  assert.equal(umpireSrc.includes('/api/admin/me'), true)
  assert.equal(umpireSrc.includes('Restricted Umpire Console'), true)

  const stateRoute = fs.readFileSync('app/api/pickleball/state/route.ts', 'utf8')
  assert.equal(stateRoute.includes('getSession()'), true)
  assert.equal(stateRoute.includes('hasPickleballStaffAccess'), true)

  const resetRoute = fs.readFileSync('app/api/pickleball/reset/route.ts', 'utf8')
  assert.equal(resetRoute.includes('getSession()'), true)
  assert.equal(resetRoute.includes('hasPickleballAdminAccess'), true)

  const coachingRoute = fs.readFileSync('app/api/pickleball/coaching/route.ts', 'utf8')
  assert.equal(coachingRoute.includes('if (session && !hasPickleballStaffAccess'), false)
  assert.equal(coachingRoute.includes('if (!session || !hasPickleballStaffAccess'), true)

  const tournRoute = fs.readFileSync('app/api/pickleball/tournaments/route.ts', 'utf8')
  assert.equal(tournRoute.includes('getSession()'), true)
  assert.equal(tournRoute.includes('hasPickleballStaffAccess'), true)
})

test('PickleballContext prevents state ping-pong loop via versionOnly check and dirtyRef gating', () => {
  const ctx = fs.readFileSync('context/PickleballContext.tsx', 'utf8')
  assert.equal(ctx.includes('versionOnly=1'), true)
  assert.equal(ctx.includes('dirtyRef.current'), true)
  assert.equal(ctx.includes('stateUpdatedAtRef'), true)
})

test('Single tournament level resolution enforces isolation and rejects cross-level pairs', () => {
  assert.equal(normalizeSingleTournamentLevel('Low Novice'), 'Low Novice')
  assert.equal(normalizeSingleTournamentLevel('High Beginners'), 'High Beginner')
  const parts = resolveLevelParts('Low Novice')
  assert.equal(parts.category, 'Novice')
  assert.equal(parts.division, 'Low')
  assert.equal(parts.divisionKey, 'Low Novice')

  assert.equal(validatePairForTournamentLevel('Low Novice', 'Novice', 'Low').valid, true)
  assert.equal(validatePairForTournamentLevel('Low Novice', 'Novice', 'High').valid, false)
  assert.equal(validatePairForTournamentLevel('Low Novice', 'Beginner', 'Low').valid, false)
  assert.equal(validatePairForTournamentLevel('High Beginner', 'Novice', 'High').valid, false)
})

test('Sequential Bracket Box auto-distribution puts first N pairs in A, next N in B without splitting pairs', () => {
  const pairs = buildSamplePairs(8, 'Novice', 'Low')
  const seq = generateSequentialBracketBoxes('t-seq', pairs, 'Low Novice', 4, 2)
  assert.equal(seq.boxes.length, 2)
  assert.equal(seq.boxes[0].name, 'Bracket A')
  assert.equal(seq.boxes[1].name, 'Bracket B')
  assert.deepEqual(seq.boxes[0].pairIds, ['pair-1', 'pair-2', 'pair-3', 'pair-4'])
  assert.deepEqual(seq.boxes[1].pairIds, ['pair-5', 'pair-6', 'pair-7', 'pair-8'])
})

test('Confirmed qualifier IDs control knockout generation cleanly', () => {
  const pairs = buildSamplePairs(8, 'Novice', 'Low')
  const pairsMap = new Map(pairs.map((p) => [p.id, p]))
  const boxes = generateSequentialBracketBoxes('t-q', pairs, 'Low Novice', 4, 2).boxes
  const matches = [
    ...generateRoundRobinMatchesForBox('t-q', 'Low Novice', boxes[0], pairsMap, '2026-12-10', 1),
    ...generateRoundRobinMatchesForBox('t-q', 'Low Novice', boxes[1], pairsMap, '2026-12-10', 7),
  ]
  const ko = generateKnockoutRoundFromQualifiers(
    't-q',
    'Low Novice',
    boxes,
    pairsMap,
    matches,
    DEFAULT_SCORING_RULES,
    '2026-12-10',
    ['pair-1', 'pair-3', 'pair-5', 'pair-7']
  )
  assert.equal(ko.error, undefined)
  assert.deepEqual(ko.qualifiedPairs.map((q) => q.pairId).sort(), ['pair-1', 'pair-3', 'pair-5', 'pair-7'])
})

test('Roulette is completely removed from User Navbar and blocked on public URLs', () => {
  const navbar = fs.readFileSync('components/layout/Navbar.tsx', 'utf8')
  assert.equal(navbar.includes('/pickleball/roulette'), false)
  assert.equal(navbar.includes('Roulette'), false)

  const mw = fs.readFileSync('middleware.ts', 'utf8')
  assert.equal(mw.includes('/pickleball/roulette'), true)

  const pubRoulette = fs.readFileSync('app/pickleball/roulette/page.tsx', 'utf8')
  assert.equal(pubRoulette.includes('Roulette Restricted to Administrators'), true)
  assert.equal(pubRoulette.includes('/api/admin/me'), true)

  const adminRoulette = fs.readFileSync('app/admin/roulette/page.tsx', 'utf8')
  assert.equal(adminRoulette.includes('/pickleball/roulette'), false)
})

test('Seeded Snake distribution separates top seeds across groups A, B, C cleanly', () => {
  const pairs = buildSamplePairs(12, 'Beginner', 'Low').map((p, idx) => ({ ...p, seed: idx + 1 }))
  const seeded = generateSeededSnakeBracketBoxes('t-snake', pairs, 'Low Beginner', 4, 2)
  assert.equal(seeded.boxes.length, 3)
  assert.equal(seeded.boxes[0].pairIds[0], 'pair-1')
  assert.equal(seeded.boxes[1].pairIds[0], 'pair-2')
  assert.equal(seeded.boxes[2].pairIds[0], 'pair-3')
  // Snake reversal on second row puts seed #4 in Group C, #5 in B, #6 in A
  assert.equal(seeded.boxes[2].pairIds[1], 'pair-4')
  assert.equal(seeded.boxes[1].pairIds[1], 'pair-5')
  assert.equal(seeded.boxes[0].pairIds[1], 'pair-6')
})

test('Best-of-3 validation and Admin manual tie-break coin toss override work accurately', () => {
  const bo3Rules = { ...DEFAULT_SCORING_RULES, bestOf: 3 }
  assert.equal(
    validateMatchScore(22, 16, bo3Rules, [
      { score1: 11, score2: 7 },
      { score1: 11, score2: 9 },
    ]).valid,
    true
  )
  assert.equal(
    validateMatchScore(20, 20, bo3Rules, [
      { score1: 11, score2: 9 },
      { score1: 9, score2: 11 },
    ]).valid,
    false
  )

  const pairs = buildSamplePairs(3, 'Novice', 'Low')
  const pairsMap = new Map(pairs.map((p) => [p.id, p]))
  const box = {
    id: 'box-coin',
    tournamentId: 't-coin',
    divisionKey: 'Low Novice',
    label: 'A',
    name: 'Bracket A',
    pairIds: ['pair-1', 'pair-2', 'pair-3'],
    maxPairs: 4,
    qualifiersCount: 2,
    locked: false,
    manualTieOrder: ['pair-2', 'pair-1', 'pair-3'],
  }
  const rows = computeBracketStandings(box, pairsMap, [], DEFAULT_SCORING_RULES)
  assert.equal(rows[0].pairId, 'pair-2')
  assert.equal(rows[1].pairId, 'pair-1')
})

test('Worked Example & Bracket Builder: Slots A1..B2 -> Cross-Group SF (A1 vs B2, B1 vs A2) -> 3rd Place -> Final + Cascade Reset', () => {
  const pairs = buildSamplePairs(8, 'Novice', 'Low')
  const pairsMap = new Map(pairs.map((p) => [p.id, p]))
  const boxes = generateSequentialBracketBoxes('t-work', pairs, 'Low Novice', 4, 2).boxes
  const matches = [
    ...generateRoundRobinMatchesForBox('t-work', 'Low Novice', boxes[0], pairsMap, '2026-12-10', 1),
    ...generateRoundRobinMatchesForBox('t-work', 'Low Novice', boxes[1], pairsMap, '2026-12-10', 7),
  ]
  matches.forEach((m) => {
    const n1 = parseInt(m.pair1Id.split('-')[1], 10)
    const n2 = parseInt(m.pair2Id.split('-')[1], 10)
    if (n1 < n2) {
      m.score1 = 11
      m.score2 = 6
      m.winnerPairId = m.pair1Id
      m.winner = m.team1
    } else {
      m.score1 = 6
      m.score2 = 11
      m.winnerPairId = m.pair2Id
      m.winner = m.team2
    }
    m.status = 'completed'
  })

  const { slots, unresolvedTieErrors } = generateQualifierSlotsFromStandings(
    't-work',
    'Low Novice',
    boxes,
    pairsMap,
    matches,
    DEFAULT_SCORING_RULES,
    2
  )
  assert.equal(unresolvedTieErrors.length, 0)
  assert.deepEqual(slots.map((s) => s.slotCode), ['A1', 'A2', 'B1', 'B2'])
  assert.equal(slots.find((s) => s.slotCode === 'A1').pairId, 'pair-1')
  assert.equal(slots.find((s) => s.slotCode === 'B2').pairId, 'pair-6')

  const bp = generatePresetKnockoutBlueprint('t-work', 'Low Novice', slots, 'cross-group', {
    includeThirdPlace: true,
    defaultDate: '2026-12-10',
  })
  assert.equal(bp.error, undefined)

  const val = validateKnockoutBlueprint(bp.matches, slots)
  assert.equal(val.valid, true)
  assert.equal(val.warnings.length, 0)

  const sf1 = bp.matches.find((m) => m.round === 'SF' && m.position === 1)
  const sf2 = bp.matches.find((m) => m.round === 'SF' && m.position === 2)
  const third = bp.matches.find((m) => m.round === '3rdPlace')
  const fin = bp.matches.find((m) => m.round === 'Final')

  assert.equal(sf1.homeSourceRef, 'A1')
  assert.equal(sf1.awaySourceRef, 'B2')
  assert.equal(sf2.homeSourceRef, 'B1')
  assert.equal(sf2.awaySourceRef, 'A2')
  assert.ok(third)
  assert.equal(sf1.loserNextMatchId, third.id)

  // Validation checks: duplicate slot and same-group R1 warning
  const brokenDup = bp.matches.map((m) =>
    m.id === sf2.id ? { ...m, awaySourceRef: 'A1' } : m
  )
  assert.equal(validateKnockoutBlueprint(brokenDup, slots).valid, false)

  const sameGroupSwap = bp.matches.map((m) => {
    if (m.id === sf1.id) return { ...m, awaySourceRef: 'A2' }
    if (m.id === sf2.id) return { ...m, awaySourceRef: 'B2' }
    return m
  })
  const sgVal = validateKnockoutBlueprint(sameGroupSwap, slots)
  assert.equal(sgVal.valid, true)
  assert.equal(sgVal.warnings.length, 2)

  // Non-power-of-2 slots (6 slots across 3 groups -> auto BYEs for top 2 seeds!)
  const sixSlots = [
    ...slots,
    { id: 's-c1', tournamentId: 't-6', divisionKey: 'Low Novice', slotCode: 'C1', groupLabel: 'C', rank: 1, pairId: 'p9', pairLabel: 'P9 & P10', wins: 3, losses: 0, pointDiff: 12, pointsScored: 33, standingPoints: 9 },
    { id: 's-c2', tournamentId: 't-6', divisionKey: 'Low Novice', slotCode: 'C2', groupLabel: 'C', rank: 2, pairId: 'p10', pairLabel: 'P11 & P12', wins: 2, losses: 1, pointDiff: 4, pointsScored: 28, standingPoints: 6 },
  ]
  const oddBp = generatePresetKnockoutBlueprint('t-6', 'Low Novice', sixSlots, 'straight-seeding', { includeThirdPlace: false })
  assert.equal(validateKnockoutBlueprint(oddBp.matches, sixSlots).valid, true)
  assert.equal(oddBp.matches.filter((m) => m.isBye).length, 2)

  // Propagate SF1 & SF2 -> 3rd Place & Final -> Edit SF1 cascade reset check
  let koState = propagateKnockoutResult(bp.matches, {
    ...sf1,
    score1: 11,
    score2: 5,
    winner: sf1.team1,
    winnerPairId: sf1.pair1Id,
    loserName: sf1.team2,
    loserPairId: sf1.pair2Id,
    status: 'completed',
  })
  const curSf2 = koState.find((m) => m.id === sf2.id)
  koState = propagateKnockoutResult(koState, {
    ...curSf2,
    score1: 11,
    score2: 7,
    winner: curSf2.team1,
    winnerPairId: curSf2.pair1Id,
    loserName: curSf2.team2,
    loserPairId: curSf2.pair2Id,
    status: 'completed',
  })

  const readyThird = koState.find((m) => m.id === third.id)
  const readyFin = koState.find((m) => m.id === fin.id)
  assert.equal(readyFin.team1, sf1.team1)
  assert.equal(readyFin.team2, curSf2.team1)
  assert.equal(readyThird.team1, sf1.team2)
  assert.equal(readyThird.team2, curSf2.team2)

  // Complete Final, then edit SF1 result -> must detect downstream dependency and reset Final + 3rdPlace!
  koState = propagateKnockoutResult(koState, {
    ...readyFin,
    score1: 11,
    score2: 9,
    winner: readyFin.team1,
    winnerPairId: readyFin.pair1Id,
    status: 'completed',
  })
  const deps = findDownstreamKnockoutDependencies(koState, sf1.id)
  assert.equal(deps.length, 1)
  assert.equal(deps[0].id, fin.id)

  const editedState = propagateKnockoutResult(
    koState,
    {
      ...sf1,
      score1: 8,
      score2: 11,
      winner: sf1.team2,
      winnerPairId: sf1.pair2Id,
      loserName: sf1.team1,
      loserPairId: sf1.pair1Id,
      status: 'completed',
    },
    true
  )
  const resetFinal = editedState.find((m) => m.id === fin.id)
  assert.equal(resetFinal.status, 'scheduled')
  assert.equal(resetFinal.winner, undefined)
  assert.equal(resetFinal.team1, sf1.team2)
})

test('Worked Example B (16 pairs, 4 groups A-D) & Starting Round selector (FINAL, SF, QF)', () => {
  assert.equal(DEFAULT_SCORING_RULES.includeThirdPlace, true)
  assert.equal(suggestStartingRound(2), 'FINAL')
  assert.equal(suggestStartingRound(4), 'SF')
  assert.equal(suggestStartingRound(8), 'QF')

  // Direct Final with 2 qualified slots
  const twoSlots = [
    { id: 's-a1', tournamentId: 't-2', divisionKey: 'Low Novice', slotCode: 'A1', groupLabel: 'A', rank: 1, pairId: 'p1', pairLabel: 'P1 & P2', wins: 3, losses: 0, pointDiff: 10, pointsScored: 33, standingPoints: 9 },
    { id: 's-b1', tournamentId: 't-2', divisionKey: 'Low Novice', slotCode: 'B1', groupLabel: 'B', rank: 1, pairId: 'p2', pairLabel: 'P3 & P4', wins: 3, losses: 0, pointDiff: 8, pointsScored: 31, standingPoints: 9 },
  ]
  const finOnly = generatePresetKnockoutBlueprint('t-2', 'Low Novice', twoSlots, 'cross-group', { startingRound: 'FINAL' })
  assert.equal(finOnly.error, undefined)
  assert.equal(finOnly.matches.length, 1)
  assert.equal(finOnly.matches[0].round, 'Final')

  const pairs = buildSamplePairs(16, 'Novice', 'Low')
  const pairsMap = new Map(pairs.map((p) => [p.id, p]))
  const boxes = generateSequentialBracketBoxes('t-16', pairs, 'Low Novice', 4, 2).boxes
  assert.equal(boxes.length, 4) // A, B, C, D

  const matches = []
  let num = 1
  for (const box of boxes) {
    const bm = generateRoundRobinMatchesForBox('t-16', 'Low Novice', box, pairsMap, '2026-12-10', num)
    matches.push(...bm)
    num += bm.length
  }
  matches.forEach((m) => {
    const n1 = parseInt(m.pair1Id.split('-')[1], 10)
    const n2 = parseInt(m.pair2Id.split('-')[1], 10)
    m.score1 = n1 < n2 ? 11 : 5
    m.score2 = n1 < n2 ? 5 : 11
    m.winnerPairId = n1 < n2 ? m.pair1Id : m.pair2Id
    m.winner = n1 < n2 ? m.team1 : m.team2
    m.status = 'completed'
  })

  const { slots } = generateQualifierSlotsFromStandings('t-16', 'Low Novice', boxes, pairsMap, matches, DEFAULT_SCORING_RULES, 2)
  assert.deepEqual(slots.map((s) => s.slotCode), ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D1', 'D2'])

  // Starting at SF with 8 slots must fail cleanly
  const badSf = generatePresetKnockoutBlueprint('t-16', 'Low Novice', slots, 'cross-group', { startingRound: 'SF' })
  assert.ok(badSf.error)

  // Starting at QF generates QF1(A1vB2), QF2(C1vD2), QF3(B1vA2), QF4(D1vC2) -> SF1, SF2 -> Final + 3rdPlace
  const qfBp = generatePresetKnockoutBlueprint('t-16', 'Low Novice', slots, 'cross-group', { startingRound: 'QF' })
  assert.equal(qfBp.error, undefined)
  assert.equal(qfBp.suggestedStartingRound, 'QF')
  assert.equal(qfBp.activeStartingRound, 'QF')

  const qf = qfBp.matches.filter((m) => m.round === 'QF')
  const sf = qfBp.matches.filter((m) => m.round === 'SF')
  const third = qfBp.matches.find((m) => m.round === '3rdPlace')
  const fin = qfBp.matches.find((m) => m.round === 'Final')

  assert.equal(qf.length, 4)
  assert.equal(sf.length, 2)
  assert.ok(third)
  assert.ok(fin)
  assert.equal(qf[0].homeSourceRef, 'A1')
  assert.equal(qf[0].awaySourceRef, 'B2')
  assert.equal(qf[1].homeSourceRef, 'C1')
  assert.equal(qf[1].awaySourceRef, 'D2')
  assert.equal(qf[2].homeSourceRef, 'B1')
  assert.equal(qf[2].awaySourceRef, 'A2')
  assert.equal(qf[3].homeSourceRef, 'D1')
  assert.equal(qf[3].awaySourceRef, 'C2')
  assert.equal(qf[0].nextMatchId, sf[0].id)
  assert.equal(qf[1].nextMatchId, sf[0].id)
  assert.equal(qf[2].nextMatchId, sf[1].id)
  assert.equal(qf[3].nextMatchId, sf[1].id)
})

// 20. Admin UI Box & Visual Bracket Visibility Regression Check
test('Admin Tournaments Page renders single-level boxes & full Visual Knockout Bracket Tree', () => {
  const adminSrc = fs.readFileSync(path.join(process.cwd(), 'app/admin/tournaments/page.tsx'), 'utf8')

  // Single-level tournaments must return all currentPairs and currentBoxes unconditionally
  assert.ok(adminSrc.includes('if (!isLegacyMultiLevel) return currentPairs'))
  assert.ok(/const filtered = !isLegacyMultiLevel\r?\n\s+\? currentBoxes/.test(adminSrc))

  // Third place toggle preserves true default when scoringRules.includeThirdPlace is omitted
  assert.ok(adminSrc.includes('setBuilderIncludeThirdPlace(rules.includeThirdPlace ?? true)'))

  // Visual Knockout Bracket Tree renders columns in order including 3rd Place & Championship Final
  assert.ok(adminSrc.includes('knockoutRoundsInOrder.map'))
  assert.ok(adminSrc.includes('Championship Final'))
  assert.ok(adminSrc.includes('3rd Place Match'))
})

console.log('\n===========================================================================')
console.log(`TOURNAMENT ENGINE & SECURITY SUMMARY: ${passed} PASSED, ${failed} FAILED`)
console.log('===========================================================================')
if (failed > 0) process.exit(1)
