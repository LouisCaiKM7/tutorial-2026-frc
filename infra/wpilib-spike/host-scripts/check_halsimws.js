// --- SPIKE CODE, NOT PRODUCTION ---
// Purpose: verify HALSimWS's WebSocket endpoint is reachable from OUTSIDE the
// container (i.e. from the host, exactly like a browser-based telemetry panel
// would connect) and is actually emitting messages, per
// docs/drafts/wpilib-embed.md #5 / #6.1.
//
// Default HALSimWS config per allwpilib docs (simulation/halsim_ws_core):
//   port 3300, resource path /wpilibws, JSON text frames (not binary).
//
// Usage: node check_halsimws.js [host] [port]
//   e.g. node check_halsimws.js localhost 3300

const WebSocket = require('ws');

const host = process.argv[2] || 'localhost';
const port = process.argv[3] || '3300';
const url = `ws://${host}:${port}/wpilibws`;

console.log(`Connecting to ${url} ...`);

const ws = new WebSocket(url);
let msgCount = 0;
const messages = [];
const TIMEOUT_MS = 15000;

const timer = setTimeout(() => {
  console.log(`\n--- RESULT after ${TIMEOUT_MS}ms ---`);
  console.log(`connected: ${ws.readyState === WebSocket.OPEN || messages.length > 0}`);
  console.log(`messages received: ${msgCount}`);
  if (messages.length > 0) {
    console.log('sample messages:');
    messages.slice(0, 5).forEach(m => console.log('  ' + m));
  } else {
    console.log('NO MESSAGES RECEIVED -- connection may be open but robot code idle/not producing HAL events yet, or simulation not actually running.');
  }
  ws.close();
  process.exit(messages.length > 0 ? 0 : 2);
}, TIMEOUT_MS);

ws.on('open', () => {
  console.log('WebSocket OPEN (handshake succeeded).');
});

ws.on('message', (data) => {
  msgCount += 1;
  const s = data.toString();
  if (messages.length < 20) messages.push(s.slice(0, 300));
});

ws.on('error', (err) => {
  console.log(`WebSocket ERROR: ${err.message}`);
  clearTimeout(timer);
  process.exit(1);
});

ws.on('close', (code, reason) => {
  console.log(`WebSocket CLOSE code=${code} reason=${reason}`);
});
