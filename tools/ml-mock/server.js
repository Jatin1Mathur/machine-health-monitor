/**
 * Mock of the hydraulic condition ML service
 * (github.com/Jatin1Mathur/hydraulic-condition-analysis).
 *
 * Same HTTP contract as the real FastAPI service:
 *   GET  /health         -> { status, model_loaded }
 *   POST /predict/cycle  -> { cooler, valve, pump, accumulator } each { label, description, confidence }
 *
 * It uses simple thresholds on sensor statistics instead of the trained model,
 * so the web app can be developed, tested in CI and demoed without the
 * 2,205-cycle dataset. Use the real service for real predictions
 * (see docker-compose.real-ml.yml).
 *
 * No dependencies: plain Node.js http module.
 */
const http = require('node:http');

const PORT = Number(process.env.PORT || 8000);
const SENSORS = ['PS1','PS2','PS3','PS4','PS5','PS6','EPS1','FS1','FS2','TS1','TS2','TS3','TS4','VS1','CE','CP','SE'];

const DESCRIPTIONS = {
  cooler: { 3: 'close to total failure', 20: 'reduced efficiency', 100: 'full efficiency' },
  valve: { 100: 'optimal', 90: 'small lag', 80: 'severe lag', 73: 'close to total failure' },
  pump: { 0: 'no leakage', 1: 'weak leakage', 2: 'severe leakage' },
  accumulator: { 130: 'optimal pressure', 115: 'slightly reduced pressure', 100: 'severely reduced pressure', 90: 'close to total failure' },
};

const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const max = (a) => a.reduce((m, v) => (v > m ? v : m), -Infinity);

/** Picks the first band whose lower bound the value reaches; confidence grows with the margin. */
function band(value, bands) {
  for (const [min, label, width] of bands) {
    if (value >= min) {
      const confidence = Math.min(0.99, 0.6 + Math.abs(value - min) / width);
      return { label, confidence: Math.round(confidence * 10000) / 10000 };
    }
  }
}

function predict(signals) {
  const out = {
    // cooling efficiency CE [%]
    cooler: band(mean(signals.CE), [[40, 100, 20], [24, 20, 16], [-Infinity, 3, 1]]),
    // peak pressure PS1 [bar]: a lagging valve builds less pressure
    valve: band(max(signals.PS1), [[185, 100, 20], [175, 90, 10], [165, 80, 10], [-Infinity, 73, 1]]),
    // volume flow FS1 [l/min]: internal leakage lowers delivered flow
    pump: band(mean(signals.FS1), [[6.5, 0, 2], [5.8, 1, 0.7], [-Infinity, 2, 1]]),
    // pressure PS2 [bar] held by the accumulator
    accumulator: band(mean(signals.PS2), [[115, 130, 20], [105, 115, 10], [95, 100, 10], [-Infinity, 90, 1]]),
  };
  for (const [component, value] of Object.entries(out)) {
    value.description = DESCRIPTIONS[component][value.label];
  }
  return out;
}

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') return send(res, 200, { status: 'ok', model_loaded: true, mock: true });
  if (req.method !== 'POST' || req.url !== '/predict/cycle') return send(res, 404, { detail: 'Not Found' });

  let raw = '';
  req.on('data', (chunk) => (raw += chunk));
  req.on('end', () => {
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return send(res, 422, { detail: 'invalid JSON' });
    }
    const signals = body && body.signals;
    const missing = SENSORS.filter((s) => !signals || !Array.isArray(signals[s]) || signals[s].length < 6);
    if (missing.length) return send(res, 422, { detail: `missing or short sensors: ${missing.join(', ')}` });
    send(res, 200, predict(signals));
  });
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`ML mock listening on :${PORT}`));
}
module.exports = { predict, server };
