/** Read-only. Never export user identifiers or property values from production. */
import { generateJwt, loadConfig, computeDefaultReportDate } from './collect-asc-analytics';
import { APP_STORE_ID } from './asc-sales';

export const requiredEvents = ['App Launched', 'Search Executed', 'Detail Opened', 'Compare Viewed'] as const;
export interface Build { version: string; build: string }
interface StoreVersions {
  data: Array<{
    attributes: { versionString: string; appVersionState?: string; appStoreState?: string; platform: string };
    relationships?: { build?: { data?: { id: string } | null } };
  }>;
  included?: Array<{ type: string; id: string; attributes: { version: string } }>;
}

export function releasedBuild(response: StoreVersions): Build {
  const released = response.data.find(({ attributes }) => attributes.platform === 'IOS' &&
    (attributes.appVersionState === 'READY_FOR_DISTRIBUTION' || attributes.appStoreState === 'READY_FOR_SALE'));
  const id = released?.relationships?.build?.data?.id;
  const number = response.included?.find(row => row.type === 'builds' && row.id === id)?.attributes.version;
  if (!released || !number) throw new Error('Published iOS version or linked build unavailable');
  return { version: released.attributes.versionString, build: number };
}

export function receiptFilter(target: Build, testFlight = false) {
  if (!/^\d+(\.\d+){1,2}$/.test(target.version) || !/^\d+(\.\d+){0,2}$/.test(target.build)) {
    throw new Error('Unexpected release version or build');
  }
  return 'properties["app_version"] == "' + target.version + '" and properties["build_number"] == "' +
    target.build + '" and properties["is_testflight"] == ' + (testFlight ? 'true' : 'false');
}

type Counts = Partial<Record<typeof requiredEvents[number], number>>;
export function missingReceipts(counts: Counts, minimum = 1) {
  return requiredEvents.filter(name => (counts[name] ?? 0) < minimum);
}

async function json(url: URL, authorization: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Authorization: authorization, Accept: 'application/json' },
    redirect: 'error', signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(url.hostname + ' returned HTTP ' + response.status);
  return response.json();
}

async function published(): Promise<Build> {
  const url = new URL('https://api.appstoreconnect.apple.com/v1/apps/' + APP_STORE_ID + '/appStoreVersions');
  url.search = new URLSearchParams({ 'filter[platform]': 'IOS', include: 'build', limit: '50' }).toString();
  return releasedBuild(await json(url, 'Bearer ' + generateJwt(loadConfig())) as StoreVersions);
}

export function totalForEvent(raw: unknown, event: string): number {
  const series = (raw as { data?: { values?: Record<string, Record<string, number>> } })?.data?.values;
  if (!series || typeof series !== 'object') throw new Error('Invalid segmentation response');
  const values = Object.values(series[event] ?? {});
  if (values.some(value => !Number.isSafeInteger(value) || value < 0)) throw new Error('Invalid event count');
  return values.reduce((sum, value) => sum + value, 0);
}

async function check() {
  const { MIXPANEL_PROJECT_ID: project, MIXPANEL_SERVICE_ACCOUNT: account, MIXPANEL_SERVICE_SECRET: secret,
    QA_APP_VERSION: version, QA_BUILD_NUMBER: build } = process.env;
  if (!project || !account || !secret) throw new Error('Missing Mixpanel service account configuration');
  if (Boolean(version) !== Boolean(build)) throw new Error('Specify both QA version and build');
  const target = version && build ? { version, build } : await published();
  const where = receiptFilter(target, !!version);
  const auth = 'Basic ' + Buffer.from(account + ':' + secret).toString('base64');
  const now = new Date(Date.now() + 9 * 3_600_000); // project days in Asia/Seoul
  const counts: Counts = {};
  for (const event of requiredEvents) {
    const url = new URL('https://mixpanel.com/api/query/segmentation');
    url.search = new URLSearchParams({
      project_id: project, event, where, type: 'general', unit: 'day',
      from_date: computeDefaultReportDate(now, 2), to_date: computeDefaultReportDate(now, 0),
    }).toString();
    counts[event] = totalForEvent(await json(url, auth), event);
  }
  const missing = missingReceipts(counts, version ? 2 : 1);
  if (missing.length) {
    console.warn('::warning::Check iOS ' + target.version + ' (' + target.build + ') receipts for ' + missing.join(', '));
    if (version || !counts['App Launched']) process.exitCode = 1;
  } else console.log('All required receipts present on iOS ' + target.version + ' (' + target.build + ')');
}

if (process.argv[1]?.endsWith('check-ios-receipts.ts')) {
  check().catch(error => {
    console.error('::error::Release receipt check failed', error instanceof Error ? error.message : 'Unknown error');
    process.exitCode = 1;
  });
}
