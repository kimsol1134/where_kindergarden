import { validSchoolId } from './share/comparisonLink';

// Keep in sync with ios/NativeApp/Sources/Services/ReviewSubmissionLink.swift.
const form = 'https://docs.google.com/forms/d/e/1FAIpQLSftp8Z2T2xUNCsZ2xRase-SxYJI2y9fgSga9dsjAhC89h8YeA/viewform';
export const correctionContact = 'privacy@kindergarden.kr';

export function submissionLink(id: string, name: string) {
  if (!validSchoolId(id) || !name.trim()) return null;
  const url = new URL(form);
  url.searchParams.set('usp', 'pp_url');
  url.searchParams.set('entry.1232816157', name);
  url.searchParams.set('entry.927994217', id);
  return url.href;
}

export function correctionDraft(id: string, reviewId?: string) {
  if (!validSchoolId(id) || !reviewId || !/^[a-zA-Z0-9/_-]{1,128}$/.test(reviewId)) return null;
  const body = '기관 코드 ' + id + '\r\n후기 코드 ' + reviewId + '\r\n정정 또는 삭제를 요청하는 이유를 적어 주세요.\r\n';
  return 'mailto:' + correctionContact + '?subject=' + encodeURIComponent('우리동네 유치원 후기 정정 요청') +
    '&body=' + encodeURIComponent(body);
}
