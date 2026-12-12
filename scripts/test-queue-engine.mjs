/**
 * Queue Engine Verification Suite
 * Run with: node scripts/test-queue-engine.mjs
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import ts from 'typescript'

const require = createRequire(import.meta.url)
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rol-queue-test-'))

let dataMod
let queueMod

try {
  fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ type: 'commonjs' }), 'utf8')
  for (const rel of ['lib/data.ts', 'lib/queue-engine.ts']) {
    const src = fs.readFileSync(path.resolve(rel), 'utf8')
    const out = ts.transpileModule(src, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    })
    const outPath = path.join(tmpDir, path.basename(rel).replace('.ts', '.js'))
    const fixedCode = out.outputText.replace(/require\((['"])\.\/data\1\)/g, `require('./data.js')`)
    fs.writeFileSync(outPath, fixedCode, 'utf8')
  }
  dataMod = require(path.join(tmpDir, 'data.js'))
  queueMod = require(path.join(tmpDir, 'queue-engine.js'))
} finally {
  // clean at exit
}

let passed = 0
let failed = 0

function test(name, fn) {
  try {
    fn()
    console.log(`✔ PASS: ${name}`)
    passed++
  } catch (err) {
    console.error(`✘ FAIL: ${name}`)
    console.error('  ', err.message || err)
    failed++
  }
}

const {
  DEFAULT_QUEUE_SETTINGS,
  normalizeSkillLevel,
  getSkillBadgeClasses,
  validateQueueScore,
  generatePairsFromPlayers,
  generateMixRound,
  buildSuggestedNextMatch,
  computeQueueLeaderboard,
} = queueMod

console.log('===========================================================================')
console.log('PICKLEBALL QUEUE ENGINE TEST SUITE')
console.log('===========================================================================')

test('Skill levels support Beginner, Intermediate, Advanced, Pro with colored badge classes', () => {
  assert.equal(normalizeSkillLevel('beginner'), 'Beginner')
  assert.equal(normalizeSkillLevel('Advanced'), 'Advanced')
  assert.equal(normalizeSkillLevel('PRO'), 'Pro')
  assert.equal(normalizeSkillLevel('unknown'), 'Intermediate')
  assert.ok(getSkillBadgeClasses('Beginner').includes('sky'))
  assert.ok(getSkillBadgeClasses('Intermediate').includes('amber'))
  assert.ok(getSkillBadgeClasses('Advanced').includes('purple'))
  assert.ok(getSkillBadgeClasses('Pro').includes('rose'))
})

test('Fixed Pairing respects fixedPartner links and excludes resting players', () => {
  const players = [
    { id: '1', name: 'Ana', sport: 'Pickleball', skillLevel: 'Advanced', wins: 0, losses: 0, gamesPlayed: 0, waitTimeMinutes: 0, sitOutCount: 0, fixedPartner: 'Ben', status: 'waiting' },
    { id: '2', name: 'Ben', sport: 'Pickleball', skillLevel: 'Beginner', wins: 0, losses: 0, gamesPlayed: 0, waitTimeMinutes: 0, sitOutCount: 0, fixedPartner: 'Ana', status: 'waiting' },
    { id: '3', name: 'Cam', sport: 'Pickleball', skillLevel: 'Intermediate', wins: 0, losses: 0, gamesPlayed: 0, waitTimeMinutes: 0, sitOutCount: 0, status: 'waiting' },
    { id: '4', name: 'Dan', sport: 'Pickleball', skillLevel: 'Intermediate', wins: 0, losses: 0, gamesPlayed: 0, waitTimeMinutes: 0, sitOutCount: 0, status: 'waiting' },
    { id: '5', name: 'Eli', sport: 'Pickleball', skillLevel: 'Pro', wins: 0, losses: 0, gamesPlayed: 0, waitTimeMinutes: 0, sitOutCount: 0, status: 'resting' },
  ]
  const { pairs, waitingPlayer } = generatePairsFromPlayers(players, [], {
    balanceByLevel: true,
    respectFixedPartners: true,
    courtCount: 2,
  })
  assert.equal(pairs.length, 2)
  assert.equal(waitingPlayer, null)
  const anaTeam = pairs.find((p) => p.player1 === 'Ana' || p.player2 === 'Ana')
  assert.ok(anaTeam && (anaTeam.player1 === 'Ben' || anaTeam.player2 === 'Ben'))
  assert.ok(!pairs.some((p) => p.player1 === 'Eli' || p.player2 === 'Eli'))
})

test('Mix Pairing prioritizes fewest gamesPlayed, balances levels, and avoids back-to-back repeat partners', () => {
  const players = [
    { id: '1', name: 'Adv1', sport: 'Pickleball', skillLevel: 'Advanced', wins: 1, losses: 0, gamesPlayed: 1, waitTimeMinutes: 0, sitOutCount: 0, status: 'waiting' },
    { id: '2', name: 'Beg1', sport: 'Pickleball', skillLevel: 'Beginner', wins: 1, losses: 0, gamesPlayed: 1, waitTimeMinutes: 0, sitOutCount: 0, status: 'waiting' },
    { id: '3', name: 'Int1', sport: 'Pickleball', skillLevel: 'Intermediate', wins: 0, losses: 1, gamesPlayed: 1, waitTimeMinutes: 0, sitOutCount: 0, status: 'waiting' },
    { id: '4', name: 'Int2', sport: 'Pickleball', skillLevel: 'Intermediate', wins: 0, losses: 1, gamesPlayed: 1, waitTimeMinutes: 0, sitOutCount: 0, status: 'waiting' },
    { id: '5', name: 'FreshA', sport: 'Pickleball', skillLevel: 'Intermediate', wins: 0, losses: 0, gamesPlayed: 0, waitTimeMinutes: 0, sitOutCount: 0, status: 'waiting' },
    { id: '6', name: 'FreshB', sport: 'Pickleball', skillLevel: 'Beginner', wins: 0, losses: 0, gamesPlayed: 0, waitTimeMinutes: 0, sitOutCount: 0, status: 'waiting' },
  ]
  const history = [
    {
      id: 'h1',
      matchNumber: 1,
      court: 'Before',
      date: '2026-12-07',
      time: '6:00 PM',
      pairANumber: 1,
      pairBNumber: 2,
      teamAPlayers: ['Adv1', 'Beg1'],
      teamBPlayers: ['Int1', 'Int2'],
      scoreA: 11,
      scoreB: 7,
      winner: 'Adv1 & Beg1',
      completedAt: new Date().toISOString(),
    },
  ]

  const suggested = buildSuggestedNextMatch(
    players,
    [],
    [],
    history,
    { ...DEFAULT_QUEUE_SETTINGS, pairingMode: 'mix', balanceByLevel: true },
    'Before'
  )
  assert.ok(suggested)
  assert.equal(suggested.court, 'Before')
  const chosen = [suggested.pairA.player1, suggested.pairA.player2, suggested.pairB.player1, suggested.pairB.player2]
  // FreshA and FreshB (0 gamesPlayed) MUST be included ahead of 1-game players
  assert.ok(chosen.includes('FreshA') && chosen.includes('FreshB'))

  // Also test exact 4-player mix avoids repeating Adv1+Beg1 back-to-back
  const round = generateMixRound(players.slice(0, 4), history, { balanceByLevel: true, maxMatches: 1 })
  assert.equal(round.matchups.length, 1)
  const m = round.matchups[0]
  const samePairAgain =
    (m.pairA.player1 === 'Adv1' && m.pairA.player2 === 'Beg1') ||
    (m.pairA.player1 === 'Beg1' && m.pairA.player2 === 'Adv1') ||
    (m.pairB.player1 === 'Adv1' && m.pairB.player2 === 'Beg1') ||
    (m.pairB.player1 === 'Beg1' && m.pairB.player2 === 'Adv1')
  assert.equal(samePairAgain, false)
})

test('Score validation respects pointsToWin and winByTwo settings', () => {
  assert.equal(validateQueueScore(11, 7, { pointsToWin: 11, winByTwo: true }).valid, true)
  assert.equal(validateQueueScore(11, 10, { pointsToWin: 11, winByTwo: true }).valid, false)
  assert.equal(validateQueueScore(11, 10, { pointsToWin: 11, winByTwo: false }).valid, true)
  assert.equal(validateQueueScore(10, 8, { pointsToWin: 11, winByTwo: true }).valid, false)
  assert.equal(validateQueueScore(11, 11, { pointsToWin: 11, winByTwo: false }).valid, false)
})

test('Leaderboard ranks by Wins first, then Win Rate %, then Point Difference, with level filter', () => {
  const players = [
    { id: 'a', name: 'Alice', skillLevel: 'Beginner', wins: 3, losses: 2, gamesPlayed: 5, pointsFor: 50, pointsAgainst: 45, sport: 'Pickleball', waitTimeMinutes: 0, sitOutCount: 0, status: 'waiting' },
    { id: 'b', name: 'Bob', skillLevel: 'Advanced', wins: 3, losses: 1, gamesPlayed: 4, pointsFor: 42, pointsAgainst: 30, sport: 'Pickleball', waitTimeMinutes: 0, sitOutCount: 0, status: 'waiting' },
    { id: 'c', name: 'Cara', skillLevel: 'Beginner', wins: 4, losses: 2, gamesPlayed: 6, pointsFor: 60, pointsAgainst: 50, sport: 'Pickleball', waitTimeMinutes: 0, sitOutCount: 0, status: 'waiting' },
    { id: 'd', name: 'Dave', skillLevel: 'Beginner', wins: 3, losses: 1, gamesPlayed: 4, pointsFor: 40, pointsAgainst: 35, sport: 'Pickleball', waitTimeMinutes: 0, sitOutCount: 0, status: 'waiting' },
  ]
  const lb = computeQueueLeaderboard(players, [], [], 'ALL')
  // 1st: Cara (4 wins), 2nd: Bob (3 wins, 75% win rate, +12 diff), 3rd: Dave (3 wins, 75% win rate, +5 diff), 4th: Alice (3 wins, 60% win rate)
  assert.deepEqual(
    lb.map((r) => r.name),
    ['Cara', 'Bob', 'Dave', 'Alice']
  )
  assert.equal(lb[1].pointDiff, 12)
  assert.equal(lb[2].pointDiff, 5)

  const beginnersOnly = computeQueueLeaderboard(players, [], [], 'Beginner')
  assert.deepEqual(
    beginnersOnly.map((r) => r.name),
    ['Cara', 'Dave', 'Alice']
  )
})

fs.rmSync(tmpDir, { recursive: true, force: true })

console.log('===========================================================================')
console.log(`QUEUE ENGINE SUMMARY: ${passed} PASSED, ${failed} FAILED`)
console.log('===========================================================================')
if (failed > 0) process.exit(1)
