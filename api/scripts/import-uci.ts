import { createReadStream, existsSync } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { SENSOR_NAMES } from '../src/domain/hydraulics';

/**
 * Imports real cycles from the UCI "Condition monitoring of hydraulic systems"
 * dataset (https://archive.ics.uci.edu/dataset/447) through the REST API.
 *
 * The dataset has one file per sensor (PS1.txt ... SE.txt), one tab-separated
 * row per cycle. This script reads the first N rows of every file, rebuilds
 * each cycle and POSTs it, so the real ML model predicts the condition.
 *
 *   npm run import:uci -- --dir ./data/uci --machine "Hydraulic Rig A" --from 1 --count 100
 */

function arg(name: string, fallback?: string): string {
  const i = process.argv.indexOf(`--${name}`);
  if (i !== -1 && process.argv[i + 1]) return process.argv[i + 1];
  if (fallback !== undefined) return fallback;
  throw new Error(`missing --${name}`);
}

const API_URL = process.env.API_URL ?? 'http://localhost:3000/api';
const dir = arg('dir');
const machineName = arg('machine', 'Hydraulic Rig (UCI)');
const from = Number(arg('from', '1'));
const count = Number(arg('count', '100'));

/** Reads rows [from, from + count) of one sensor file without loading the whole file. */
async function readRows(file: string): Promise<number[][]> {
  const rows: number[][] = [];
  const rl = readline.createInterface({ input: createReadStream(file), crlfDelay: Infinity });
  let line = 0;
  for await (const text of rl) {
    line++;
    if (line < from) continue;
    if (line >= from + count) break;
    rows.push(text.trim().split(/\s+/).map(Number));
  }
  rl.close();
  return rows;
}

async function main() {
  for (const s of SENSOR_NAMES) {
    if (!existsSync(path.join(dir, `${s}.txt`))) throw new Error(`${s}.txt not found in ${dir}`);
  }

  const bySensor: Record<string, number[][]> = {};
  for (const s of SENSOR_NAMES) bySensor[s] = await readRows(path.join(dir, `${s}.txt`));
  const n = Math.min(...SENSOR_NAMES.map((s) => bySensor[s].length));

  const machines = (await (await fetch(`${API_URL}/machines`)).json()) as { id: number; name: string }[];
  let machine = machines.find((m) => m.name === machineName);
  if (!machine) {
    const res = await fetch(`${API_URL}/machines`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: machineName, line: 'UCI test rig', location: 'ZeMA, Saarbrücken' }),
    });
    machine = (await res.json()) as { id: number; name: string };
  }

  const start = Date.now() - n * 60_000;
  let stored = 0;
  for (let i = 0; i < n; i++) {
    const signals = Object.fromEntries(SENSOR_NAMES.map((s) => [s, bySensor[s][i]]));
    const res = await fetch(`${API_URL}/machines/${machine.id}/cycles`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ cycleNo: from + i, recordedAt: new Date(start + i * 60_000).toISOString(), signals }),
    });
    if (res.status === 201) stored++;
    else if (res.status !== 409) throw new Error(`cycle ${from + i}: HTTP ${res.status} ${await res.text()}`);
  }
  console.log(`${machine.name}: imported ${stored} of ${n} cycles (${from}..${from + n - 1})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
