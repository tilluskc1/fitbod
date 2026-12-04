// Beta retention report: node scripts/beta-report.mjs (--file events.json | --token <access token>) [--list | --exclude id,id]
// Reads anonymous usage events only (tester id, event name, time). Prints the count, the rate and the two groups left out.
import { readFileSync } from 'node:fs';
import { eventOf } from '../src/lib/adminData.ts';
import { betaReport, formatBetaReport, testerRows, formatTesterRows } from '../src/lib/betaRetention.ts';
import { FIREBASE } from '../src/lib/firebase.ts';

const args = process.argv.slice(2);
const flag = (name) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
};
const file = flag('file');
const token = flag('token') ?? process.env.BETA_TOKEN;
const exclude = (flag('exclude') ?? process.env.BETA_EXCLUDE ?? '').split(',').map((id) => id.trim()).filter(Boolean);

if (!file && !token) {
  console.error('Give --file events.json (Firestore documents) or --token <access token> (or BETA_TOKEN). Add --exclude id,id for test accounts.');
  process.exit(2);
}

async function fetchDocs() {
  const docs = [];
  let pageToken = '';
  do {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE.projectId}/databases/(default)/documents/events?pageSize=300${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`;
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error(`Firestore answered ${response.status}`);
    const body = await response.json();
    docs.push(...(body.documents ?? []));
    pageToken = body.nextPageToken ?? '';
  } while (pageToken);
  return docs;
}

const docs = file ? JSON.parse(readFileSync(file, 'utf8')) : await fetchDocs();
const events = docs.map(eventOf).filter(Boolean);
if (args.includes('--list')) console.log(formatTesterRows(testerRows(events, new Date())));
else console.log(formatBetaReport(betaReport(events, new Date(), exclude)));
