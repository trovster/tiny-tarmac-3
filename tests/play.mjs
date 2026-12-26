// Lets the bot drive every level and prints how it got on: node tests/play.mjs
import { modules } from './harness.mjs'
const { server, result: [{ Run, LEVELS }, { Bot }] } = await modules(['game/Run', 'game/Bot'])
const DT = 1 / 120
for (const def of LEVELS) {
  const run = new Run(def), bot = new Bot(run)
  let roll = 0, bumps = 0
  while (!run.done && run.time < 600) {
    run.step(DT, bot.input(DT)); roll = Math.max(roll, Math.abs(run.vehicle.lean))
    for (const e of run.events.splice(0)) if (e.type === 'bump' && e.power > 1.5) bumps++
  }
  console.log(def.name.padEnd(12), run.done ? 'done' : 'STUCK', `${run.time.toFixed(0)}s`, `stop ${run.stop}/5`, `lost ${run.lost}`, `bumps ${bumps}`, `lean ${(roll * 57.3).toFixed(1)}°`)
}
await server.close()
