/**
 * App Store Connect Sales & Trends. See docs/ASC_ANALYTICS_CRON.md.
 * Use --day YYYY-MM-DD, --month YYYY-MM, --from YYYY-MM-DD --to YYYY-MM-DD
 * or --retry for daily T-2 / T-3 / T-7. No credentials are printed.
 */
import { APP_STORE_ID, emptyReport, normalizeDate, reportDays, summarizeSalesReport, validateTarget,
  type SalesReportResult } from './asc-sales';
export { normalizeDate, type SalesReportResult } from './asc-sales';
import { config } from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';
import jwt from 'jsonwebtoken';

// .env.testflight.local 우선, .env.local fallback
config({ path: '.env.testflight.local' });
config({ path: '.env.local' });
config();

// ============================================================================
// 타입 정의 (any 타입 사용 금지 — CLAUDE.md 절대 규칙)
// ============================================================================

export interface AscApiConfig {
  keyId: string;         // APP_STORE_CONNECT_API_KEY_ID
  issuerId: string;      // APP_STORE_CONNECT_API_KEY_ISSUER_ID
  privateKey: string;    // .p8 파일 내용
  appId: string;         // APP_STORE_APP_ID (Apple Identifier, CSV 행 필터)
  vendorNumber: string;  // APP_STORE_VENDOR_NUMBER (Sales Reports API 필수, appId와 별개)
}

export interface AscDailyMetric {
  date: string;         // YYYY-MM-DD (JOIN key)
  cohort_date: string;  // YYYY-MM-DD (= date for daily snapshot)
  metric_name: string;  // "first_time_downloads" | "redownloads" | "sessions" | "impressions" | "page_views"
  value: number;
  source: string;       // "asc_sales_report_daily" | "asc_sales_report_monthly" | "asc_analytics_report"
}

export interface AscCollectionResult {
  collected_at: string;                       // ISO-8601
  period: { start: string; end: string };     // YYYY-MM-DD
  metrics: AscDailyMetric[];
  app_id?: string;
}

// Analytics Reports API 응답 타입
interface AnalyticsReportRequest {
  id: string;
  type: string;
  attributes: {
    accessType: string;
    stoppedDueToInactivity: boolean;
  };
}

interface AnalyticsReportRequestResponse {
  data: AnalyticsReportRequest;
}

interface AnalyticsReportInstance {
  id: string;
  type: string;
  attributes: {
    granularity: string;
    processingDate: string;
    size: number;
  };
  links: {
    url: string;
  };
}

interface AnalyticsReportInstancesResponse {
  data: AnalyticsReportInstance[];
}

// ============================================================================
// 유틸리티
// ============================================================================

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function log(message: string): void {
  process.stdout.write(`${message}\n`);
}

function logError(message: string): void {
  process.stderr.write(`ERROR: ${message}\n`);
}

function logWarn(message: string): void {
  process.stderr.write(`WARN: ${message}\n`);
}

// ============================================================================
// JWT 생성 (ES256, 20분 만료)
// ============================================================================

export function generateJwt(config: AscApiConfig): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: config.issuerId,
    iat: now,
    exp: now + 1200, // 20분
    aud: 'appstoreconnect-v1',
  };

  const token = jwt.sign(payload, config.privateKey, {
    algorithm: 'ES256',
    header: {
      alg: 'ES256',
      kid: config.keyId,
      typ: 'JWT',
    },
  });

  return token;
}

// ============================================================================
// ASC API 헬퍼
// ============================================================================

async function ascFetch(
  jwtToken: string,
  url: string,
  acceptOverride?: string
): Promise<Response> {
  await delay(500);
  return fetch(url, {
    signal: AbortSignal.timeout(30_000),
    headers: {
      Authorization: `Bearer ${jwtToken}`,
      Accept: acceptOverride ?? 'application/json',
    },
  });
}

// Sales Report 응답은 gzip 바이너리. Content-Encoding: gzip이면 fetch가 자동 decompress하지만,
// Apple은 Content-Type: application/a-gzip으로 raw gzip을 보내는 경우가 있어 수동 처리.
async function readMaybeGzippedText(response: Response): Promise<string> {
  const buf = Buffer.from(await response.arrayBuffer());
  const isGzipMagic = buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b;
  if (isGzipMagic) {
    return zlib.gunzipSync(buf).toString('utf-8');
  }
  return buf.toString('utf-8');
}

// ============================================================================
// Sales Reports API (Primary)
// GET /v1/salesReports?filter[reportType]=SALES&filter[reportSubType]=SUMMARY
// 동기 응답. 앱과 상품 유형을 검증한 뒤 적격 Units만 합산.
//   - DAILY:   reportDate = YYYY-MM-DD (단일 일자, T-2 lag)
//   - MONTHLY: reportDate = YYYY-MM    (완료된 월만 가능)
// 보고서를 받지 못한 날과 0건이 명시된 날은 다르다.
// ============================================================================

export type SalesReportRequest =
  | { frequency: 'DAILY'; reportDate: string /* YYYY-MM-DD */ }
  | { frequency: 'MONTHLY'; reportDate: string /* YYYY-MM */ };

export async function fetchSalesReport(
  config: AscApiConfig,
  request: SalesReportRequest
): Promise<SalesReportResult> {
  const jwtToken = generateJwt(config);
  const sourceTag =
    request.frequency === 'DAILY' ? 'asc_sales_report_daily' : 'asc_sales_report_monthly';

  const params = new URLSearchParams({
    'filter[frequency]': request.frequency,
    'filter[reportType]': 'SALES',
    'filter[reportSubType]': 'SUMMARY',
    'filter[vendorNumber]': config.vendorNumber,
    'filter[reportDate]': request.reportDate,
  });

  const url = `https://api.appstoreconnect.apple.com/v1/salesReports?${params.toString()}`;
  log('[ASC] Fetching Sales Report ' + request.frequency + ' ' + request.reportDate);

  const response = await ascFetch(jwtToken, url, 'application/a-gzip');

  if (response.status === 404) {
    const text = await response.text();
    if (text.includes('NOT_FOUND') || /no sales/i.test(text)) {
      logWarn(
        `Sales Report ${request.frequency} ${request.reportDate}: no data yet (404 NOT_FOUND). Download count unknown.`
      );
      return emptyReport('not_available');
    }
    throw new Error('Unexpected Sales Report API 404');
  }
  if (!response.ok) throw new Error('Sales Report API HTTP ' + response.status);
  return summarizeSalesReport(await readMaybeGzippedText(response), config.appId, sourceTag, request.reportDate);
}

export function parseSalesReportCsv(
  tsvContent: string, appId: string, source: string = 'asc_sales_report_daily'
): AscDailyMetric[] {
  return summarizeSalesReport(tsvContent, appId, source).metrics;
}

// ============================================================================
// Analytics Reports API (Optional — 3단계 비동기 흐름)
// Step 1: POST /v1/analyticsReportRequests
// Step 2: poll GET /v1/analyticsReportRequests/{id} until state == COMPLETED
// Step 3: GET /v1/analyticsReports/{id}/instances → download
// ============================================================================

export async function fetchAnalyticsReport(
  config: AscApiConfig,
  startDate: string,
  endDate: string
): Promise<AscDailyMetric[]> {
  const jwtToken = generateJwt(config);

  // Step 1: Report Request 생성
  log(`[ASC Analytics] Step 1: Creating report request for ${startDate} ~ ${endDate}...`);
  const createRes = await fetch(
    'https://api.appstoreconnect.apple.com/v1/analyticsReportRequests',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jwtToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        data: {
          type: 'analyticsReportRequests',
          attributes: {
            accessType: 'ONE_TIME_SNAPSHOT',
          },
          relationships: {
            app: {
              data: {
                type: 'apps',
                id: config.appId,
              },
            },
          },
        },
      }),
    }
  );

  if (!createRes.ok) {
    const text = await createRes.text();
    throw new Error(`Analytics Report Request failed ${createRes.status}: ${text.slice(0, 200)}`);
  }

  const createBody = await createRes.json() as AnalyticsReportRequestResponse;
  const requestId = createBody.data.id;
  log(`[ASC Analytics] Request ID: ${requestId}`);

  // Step 2: polling — 최대 10분, 30초 간격
  const POLL_INTERVAL_MS = 30_000;
  const MAX_WAIT_MS = 600_000;
  const deadline = Date.now() + MAX_WAIT_MS;

  log('[ASC Analytics] Step 2: Polling for completion...');
  let instancesUrl = '';

  while (Date.now() < deadline) {
    await delay(POLL_INTERVAL_MS);

    const freshJwt = generateJwt(config);
    const pollRes = await fetch(
      `https://api.appstoreconnect.apple.com/v1/analyticsReportRequests/${requestId}/reports`,
      {
        headers: {
          Authorization: `Bearer ${freshJwt}`,
          Accept: 'application/json',
        },
      }
    );

    if (!pollRes.ok) {
      logWarn(`Poll response ${pollRes.status}, continuing...`);
      continue;
    }

    const pollBody = await pollRes.json() as AnalyticsReportInstancesResponse;
    if (pollBody.data && pollBody.data.length > 0) {
      // 첫 번째 인스턴스 사용
      instancesUrl = pollBody.data[0].links.url;
      log(`[ASC Analytics] Report ready: ${instancesUrl}`);
      break;
    }

    log('[ASC Analytics] Not ready yet, waiting...');
  }

  if (!instancesUrl) {
    process.stderr.write('ERROR: Analytics Report timed out after 10 minutes.\n');
    process.exit(1);
  }

  // Step 3: 데이터 다운로드
  log('[ASC Analytics] Step 3: Downloading report data...');
  const freshJwt2 = generateJwt(config);
  const dataRes = await fetch(instancesUrl, {
    headers: {
      Authorization: `Bearer ${freshJwt2}`,
      Accept: 'application/json',
    },
  });

  if (!dataRes.ok) {
    throw new Error(`Analytics data download failed ${dataRes.status}`);
  }

  const text = await dataRes.text();
  return parseAnalyticsReportData(text);
}

function parseAnalyticsReportData(
  content: string
): AscDailyMetric[] {
  const metrics: AscDailyMetric[] = [];
  const lines = content.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length < 2) return metrics;

  const headers = lines[0].split('\t').map((h) => h.trim().toLowerCase());
  const dateIdx = headers.findIndex((h) => h === 'date' || h === 'day');
  const metricIdx = headers.findIndex((h) => h === 'value' || h === 'count');
  const nameIdx = headers.findIndex((h) => h === 'metric' || h === 'metric name');

  if (dateIdx === -1 || metricIdx === -1) {
    logWarn(`Analytics report missing required columns. headers=${headers.join(',')}`);
    return metrics;
  }

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split('\t');
    const rawDate = cols[dateIdx]?.trim() ?? '';
    const valueStr = cols[metricIdx]?.trim() ?? '0';
    const metricName = nameIdx !== -1 ? (cols[nameIdx]?.trim() ?? 'sessions') : 'sessions';
    const value = parseFloat(valueStr);

    const date = normalizeDate(rawDate);
    if (!date || isNaN(value)) continue;

    metrics.push({
      date,
      cohort_date: date,
      metric_name: metricName.toLowerCase().replace(/\s+/g, '_'),
      value,
      source: 'asc_analytics_report',
    });
  }

  return metrics;
}

// ============================================================================
// 결과 저장 (월별 파일에 dedupe 후 누적)
// 키: date|metric_name|source — 같은 날짜·소스를 다시 수집하면 새 값으로 갱신.
// DAILY 수집을 매일 돌리면 같은 월 파일에 자연스럽게 누적된다.
// ============================================================================

export function mergeAndSave(result: AscCollectionResult, outputDir: string): void {
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const monthKey = result.period.start.slice(0, 7); // YYYY-MM
  const filename = `asc-analytics-${monthKey}.json`;
  const outputPath = path.join(outputDir, filename);

  if (!result.metrics.length) return;
  let existingMetrics: AscDailyMetric[] = [];
  let appId = result.app_id;
  if (fs.existsSync(outputPath)) {
    // A corrupt previous file must survive for investigation.
    const parsed = JSON.parse(fs.readFileSync(outputPath, 'utf-8')) as AscCollectionResult;
    if (!Array.isArray(parsed.metrics)) throw new Error('Missing metrics in ' + filename);
    if (parsed.app_id && appId && parsed.app_id !== appId) throw new Error('Cannot merge different apps');
    appId ??= parsed.app_id;
    const refreshed = new Set(result.metrics.filter(row => row.source.startsWith('asc_sales_report_'))
      .map(row => row.date + '|' + row.source));
    existingMetrics = parsed.metrics.filter(row => !refreshed.has(row.date + '|' + row.source));
  }

  const dedupe = new Map<string, AscDailyMetric>();
  for (const m of existingMetrics) {
    dedupe.set(`${m.date}|${m.metric_name}|${m.source}`, m);
  }
  for (const m of result.metrics) {
    dedupe.set(`${m.date}|${m.metric_name}|${m.source}`, m);
  }

  const merged = Array.from(dedupe.values()).sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.metric_name !== b.metric_name) return a.metric_name.localeCompare(b.metric_name);
    return a.source.localeCompare(b.source);
  });

  const dates = merged.map((m) => m.date).sort();
  const finalResult: AscCollectionResult = {
    collected_at: result.collected_at,
    app_id: appId,
    period: {
      start: dates[0] ?? result.period.start,
      end: dates[dates.length - 1] ?? result.period.end,
    },
    metrics: merged,
  };

  const temporary = outputPath + '.' + process.pid + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify(finalResult, null, 2), { mode: 0o600 });
  fs.renameSync(temporary, outputPath);
  log(
    `[ASC] Saved to: ${outputPath} (added ${result.metrics.length}, total ${merged.length}, period ${finalResult.period.start} ~ ${finalResult.period.end})`
  );
}

// ============================================================================
// 환경 변수 로드 + Config 생성
// ============================================================================

export function loadConfig(): AscApiConfig {
  const keyId = process.env.APP_STORE_CONNECT_API_KEY_ID ?? '';
  const issuerId =
    process.env.APP_STORE_CONNECT_API_ISSUER_ID ??
    process.env.APP_STORE_CONNECT_API_KEY_ISSUER_ID ??
    '';
  const keyPath =
    process.env.APP_STORE_CONNECT_API_KEY_FILEPATH ??
    process.env.APP_STORE_CONNECT_API_KEY_PATH ??
    '';
  const appId = process.env.APP_STORE_APP_ID?.trim() || APP_STORE_ID;
  const vendorNumber = process.env.APP_STORE_VENDOR_NUMBER ?? '';

  if (!keyId || !issuerId || !keyPath || !appId) {
    return { keyId, issuerId, privateKey: '', appId, vendorNumber };
  }

  const expandedPath = keyPath.startsWith('~')
    ? path.join(process.env.HOME ?? '', keyPath.slice(1))
    : keyPath;

  if (!fs.existsSync(expandedPath)) {
    logWarn(`Private key file not found: ${expandedPath}`);
    return { keyId, issuerId, privateKey: '', appId, vendorNumber };
  }

  const privateKey = fs.readFileSync(expandedPath, 'utf-8');
  return { keyId, issuerId, privateKey, appId, vendorNumber };
}

// ============================================================================
// CLI 인수 파싱 (manual process.argv.slice(2) 패턴)
// ============================================================================

interface CliArgs {
  dryRun: boolean;
  retry: boolean;
  from: string | null;
  to: string | null;
  useAnalytics: boolean;
  month: string | null; // YYYY-MM (MONTHLY backfill)
  day: string | null;   // YYYY-MM-DD (DAILY single-day collection)
  appIdOverride: string | null;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    dryRun: false,
    retry: false, from: null, to: null,
    useAnalytics: false,
    month: null,
    day: null,
    appIdOverride: null,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      args.dryRun = true;
    } else if (arg === '--retry') {
      args.retry = true;
    } else if (arg === '--from' && argv[i + 1]) {
      args.from = argv[++i];
    } else if (arg === '--to' && argv[i + 1]) {
      args.to = argv[++i];
    } else if (arg === '--analytics') {
      args.useAnalytics = true;
    } else if (arg === '--month' && argv[i + 1]) {
      args.month = argv[i + 1];
      i++;
    } else if (arg === '--day' && argv[i + 1]) {
      args.day = argv[i + 1];
      i++;
    } else if (arg === '--app-id' && argv[i + 1]) {
      args.appIdOverride = argv[i + 1];
      i++;
    } else if (arg !== '--') {
      throw new Error('Unknown or incomplete collector argument');
    }
  }

  if (Boolean(args.from) !== Boolean(args.to)) throw new Error('Supply both --from and --to');
  if (Number(args.retry) + Number(!!args.from) + Number(!!args.day) + Number(!!args.month) > 1 ||
      (args.useAnalytics && (args.retry || args.from || args.day))) throw new Error('Conflicting period options');
  if (args.day && normalizeDate(args.day) !== args.day) throw new Error('Invalid --day');
  if (args.month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(args.month)) throw new Error('Invalid --month');
  return args;
}

/**
 * UTC 기준 N일 전 날짜를 YYYY-MM-DD로 반환.
 * Apple ASC daily report는 보통 T-2 일자가 안정적으로 제공됨.
 */
export function computeDefaultReportDate(now: Date = new Date(), lagDays: number = 2): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - lagDays);
  return d.toISOString().slice(0, 10);
}

// ============================================================================
// 메인 엔트리포인트
// ============================================================================

export async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const args = parseArgs(argv);

  const loadedConfig = loadConfig();
  const ascConfig: AscApiConfig = args.appIdOverride
    ? { ...loadedConfig, appId: args.appIdOverride }
    : loadedConfig;

  validateTarget(ascConfig.appId);
  if (args.dryRun) {
    if (ascConfig.privateKey && ascConfig.keyId && ascConfig.issuerId) {
      generateJwt(ascConfig);
      log('[dry-run] Signing configuration OK.');
    } else log('[dry-run] Signing skipped. Missing credentials.');
    log('[dry-run] No API calls made.');
    return;
  }

  // 실제 수집 모드 — 환경변수 필수
  const missing: string[] = [];
  if (!ascConfig.keyId) missing.push('APP_STORE_CONNECT_API_KEY_ID');
  if (!ascConfig.issuerId) missing.push('APP_STORE_CONNECT_API_ISSUER_ID');
  if (!ascConfig.privateKey) missing.push('APP_STORE_CONNECT_API_KEY_FILEPATH (or file not found)');
  if (!ascConfig.appId) missing.push('APP_STORE_APP_ID (or --app-id CLI flag)');
  if (!args.useAnalytics && !ascConfig.vendorNumber) {
    missing.push('APP_STORE_VENDOR_NUMBER (required for Sales Reports API)');
  }

  if (missing.length > 0) {
    logError(`Missing required environment variables:\n  ${missing.join('\n  ')}`);
    logError('Set them in .env.testflight.local or .env.local and retry.');
    process.exit(1);
  }

  const outputDir = path.resolve('scripts/data-output');
  if (args.useAnalytics) {
    const month = args.month ?? new Date().toISOString().slice(0, 7);
    const period = monthPeriod(month);
    const metrics = await fetchAnalyticsReport(ascConfig, period.start, period.end);
    mergeAndSave({ collected_at: new Date().toISOString(), app_id: ascConfig.appId, period, metrics }, outputDir);
    return;
  }

  const now = new Date();
  const days = args.from && args.to ? reportDays(args.from, args.to)
    : args.retry ? [2, 3, 7].map(lag => computeDefaultReportDate(now, lag))
    : [args.day ?? computeDefaultReportDate(now)];
  const requests: SalesReportRequest[] = args.month ? [{ frequency: 'MONTHLY', reportDate: args.month }]
    : days.map(reportDate => ({ frequency: 'DAILY', reportDate }));
  const audit = await collectSalesBatch(requests, outputDir, request => fetchSalesReport(ascConfig, request));
  if (audit.some(row => row.status === 'failed')) throw new Error('Failed sales requests. Inspect the status file.');
}

function monthPeriod(month: string) {
  const [year, number] = month.split('-').map(Number);
  return { start: month + '-01', end: new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10) };
}

export async function collectSalesBatch(
  requests: SalesReportRequest[], outputDir: string, load: (request: SalesReportRequest) => Promise<SalesReportResult>
) {
  fs.mkdirSync(outputDir, { recursive: true });
  const audit: Array<SalesReportRequest & Omit<SalesReportResult, 'metrics'> & { checkedAt: string }> = [];
  for (const request of requests) {
    const checkedAt = new Date().toISOString();
    const date = request.reportDate;
    let result: SalesReportResult;
    try {
      result = await load(request);
      const period = request.frequency === 'MONTHLY' ? monthPeriod(date) : { start: date, end: date };
      if (result.metrics.length) mergeAndSave({
        app_id: APP_STORE_ID, collected_at: checkedAt, period, metrics: result.metrics,
      }, outputDir);
    } catch (error) {
      result = emptyReport('failed');
      const message = error instanceof Error ? error.message : 'Collection failed';
      // Only local errors and HTTP codes. No response bodies, credentials or request URLs.
      logError(date + ' ' + (message.startsWith('Sales Report API HTTP') ? message : 'Collection or validation failed'));
    }
    const { status, rows, matched, excluded, adjustments } = result;
    audit.push({ ...request, checkedAt, status, rows, matched, excluded, adjustments });
    fs.writeFileSync(path.join(outputDir, 'asc-sales-status.json'), JSON.stringify(audit, null, 2), { mode: 0o600 });
    if (status !== 'collected' && status !== 'zero') logWarn('Sales report ' + date + ' ' + status);
  }
  return audit;
}

// スクリプトとして直接実行された場合のみmainを呼ぶ
const isMain =
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith('collect-asc-analytics.ts') ||
    process.argv[1].endsWith('collect-asc-analytics.js'));

if (isMain) {
  main().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`FATAL: ${message}\n`);
    process.exit(1);
  });
}
