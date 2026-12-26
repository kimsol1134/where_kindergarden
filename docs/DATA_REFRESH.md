# Public data freshness and refresh operations

The public app data is validated as one release unit. `public/data/freshness.json`
is the machine-readable status used to block stale or partial publication.

| Dataset | Authoritative source | Target freshness | Automated workflow | Publication gate |
| --- | --- | --- | --- | --- |
| Kindergarten disclosure | 유치원알리미 official disclosure + identifier registry | 14 days | `weekly-catalog-refresh.yml` | complete component coverage; published rows keep official IDs; operating-registry join ≥ 99% (휴원·폐원 omitted) |
| Region codes | 유치원알리미 official region-code table | 14 days | `weekly-catalog-refresh.yml` | official row set and required current codes |
| Vacancy | 처음학교로 live vacancy pages | 72 hours | `daily-vacancy-refresh.yml` | all districts and every positive row, with matching age-group totals and a verified publication window |
| Review links | Published review catalog + Naver discovery | discovery twice monthly; published content target 30 days | `semimonthly-review-discovery.yml`, `review-verification-incremental.yml` | strict candidate filter; removals and new publication remain human-approved |

Review discovery is intentionally not allowed to publish search hits directly.
The search score can be high for nearby-business ads or incidental institution
mentions. The scheduled workflow rotates two stable catalog shards, filters for
parent experience/decision intent, and uploads candidates for curation. This is
the safety boundary that keeps freshness work from lowering review precision.

When an institution disappears from the current official catalog, its approved
reviews leave the active public shards but are not deleted. They move to
`scripts/data/retired-reviews.json`. The weekly catalog job commits that archive,
validates that it does not overlap the active catalog, and automatically restores
the reviews if the same official institution ID reappears later.

## 정원과 현원

- `capacity`는 이전 버전과 같은 비교 기준 정원이다. 인가 총정원과 만 3·4·5세, 혼합, 특수학급 정원 합계 중 큰 값이다. 정원 정렬, 공시 현원 조건과 1인당 교실 면적에 같은 분모를 쓴다. 학급 편성, 실제 돌봄 가능 여부나 현재 모집 인원은 알 수 없다.
- 다음 수집부터 `authorized_capacity`에 인가 총정원 양수 원값을 보관한다. 미제공·0은 `null`로 두고 학급 합계만 비교 기준으로 사용한다. 이 필드가 없는 기존 자료에서 인가 총정원을 추정해 채우지 않는다. 음수나 분수, 새 필드와 비교 기준의 모순은 수집·검증 단계에서 중단한다.
- `pnpm exec tsx scripts/audit-disclosures.ts`로 비교 기준 정원과 학급별 정원 합계 차이, 현원 세부 값의 합계, 연락처·차량·시설 등 확인이 필요한 항목 수를 본다. 항목별 중복이 있다. 공식 결원은 별도 자료와 공개 기간을 확인한다.

## 후기 게시글 주소

iOS와 웹은 옛 네이버 카페 주소를 HTTPS로 열고, 카페 원문에 붙은 `art` 검색 문맥을 제외한 주소로 비교한다. 카페와 게시글을 구분하는 `clubid`, `articleid` 등은 유지한다. 다른 서비스의 같은 이름 매개변수는 변경하지 않는다. 원자료와 수집 증빙은 그대로 유지하므로 원자료 파일과 화면의 링크 수가 다를 수 있다. 이 처리는 로그인이나 가입 조건을 바꾸지 않는다.

같은 원의 중복 게시글을 한 번만 보여 주고, 여러 원과 연결된 게시글에는 기관을 확인하라는 안내를 표시한다. `pnpm exec tsx scripts/audit-review-access.ts`로 다시 뽑은 표본의 주소, 기관과 순서를 확인한다. 표본이 달라지면 이전 행 번호로 결정을 옮기지 않는다. 정적 빌드 뒤 `pnpm exec tsx scripts/verify-review-export.ts`로 목록과 상세용 파일을 대조한다.

## Commands

```bash
# Refresh every public dataset and write the freshness manifest.
pnpm refresh:data

# Validate current files without changing them.
pnpm validate:data

# Re-check current official sources without publishing.
pnpm sync:region-codes -- --check
pnpm sync:kindergartens -- --dry-run
pnpm sync:vacancy -- --test
```

All writers use validated snapshots and atomic replacement. A failed or partial
collection must exit before replacing the last known-good public file. Workflows
commit only the files they own, then poll the production freshness manifest for
up to ten minutes so a repository update without a completed deployment fails
visibly.

Weekly catalog validation uses `--freshness kindergartens,reviews,regionCodes`.
Daily vacancy validation uses `--freshness vacancy`. Structure, checksums and
cross-references are still checked for every public file; only freshness SLAs
are scoped to the datasets that workflow publishes. This keeps a stale vacancy
snapshot from blocking an official catalog update, and the reverse.

Disclosure rows missing from the current operating registry (휴원/폐원 제외
검색) are omitted from the published catalog instead of failing the whole sync.
The join still requires at least 99% of disclosure rows to match. Removed
institutions retire their reviews through `sync:reviews-catalog`.

## Required GitHub secrets

- `KAKAO_REST_API_KEY` for missing official coordinate fallback
- `NAVER_CLIENT_ID` and `NAVER_CLIENT_SECRET` for review candidate discovery

The vacancy source currently omits an intermediate TLS certificate. The sync
script downloads that issuer certificate, verifies its pinned SHA-256 fingerprint,
subject and validity window, and adds it to Node's normal trusted CA set for this
host; it never disables TLS verification globally.

## Review checks before publishing

- Run `pnpm type-check` for the app and `pnpm type-check:tools` for the active collection, validation and reporting scripts. Frozen experiment snapshots are archival, outside the second check.
- Use `pnpm exec tsx scripts/merge-sigungu-to-region.ts --dry-run` before a regional merge. Explicitly rejected or pending content, unsafe URLs, unsupported access modes and mismatched institution IDs should interrupt publication. Older records can omit access and approval metadata. Omission never establishes public access or the author's identity.
- Use `pnpm exec tsx scripts/audit-review-access.ts "$PRIVATE_OUTPUT"` in a new, private directory. The CSVs are blank work queues for access coverage, identity conflicts and a reproducible sample of 100 links. Re-running with the same path overwrites those files. Verify the actual institution, address, date and logged-out access manually before recording the results. A shared URL or changed name is a reason to verify the source, not grounds for automatic removal.
- The static web export includes a count file and 64 small groups spread across regions. They use the same validated review index as the public directory. Search loads counts, details fetch a group, and the full archive remains available on errors. Group checks verify dates, counts and, if Web Crypto is available, the exported digest. Use `pnpm exec tsx scripts/verify-review-export.ts` and `pnpm exec tsx scripts/verify-school-pages.ts` after `pnpm build` to verify the actual files in `out/`. These checks do not establish live access or crawlability.

### Official vacancy reopening

The live file must include `publicationPeriod` with `opensOn`, `closesOn` and the central admissions portal announcement source. The collector obtains that window when public publication is explicitly enabled. An education-office announcement alone is provisional. Nonpublic test output is never a valid substitute for the live file. Run the collector, validator and clients with compatible schemas before reopening.

The KST start and completion dates must match, all districts must succeed, and every positive school must have reconciled detail rows. The web and iOS clients reject active files without this proof, including older cached active records. A closure still contains no live counts. The last day ends at midnight KST even if the snapshot is less than 72 hours old. The client displays a verification notice until a valid new publication is available. If the official district list changes, review the native count and the iOS release before enabling that year's data. The original archived snapshot remains historical and is never used as the live source.
