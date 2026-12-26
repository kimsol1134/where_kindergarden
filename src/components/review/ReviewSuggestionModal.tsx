'use client';

import { ActionDialog } from '@/components/common/ActionDialog';
import { useKindergartenStore } from '@/stores/kindergartenStore';
import { correctionContact, correctionDraft, submissionLink } from '@/lib/review-submission';
import { useState } from 'react';
import Flag from 'lucide-react/dist/esm/icons/flag';
import Loader2 from 'lucide-react/dist/esm/icons/loader-2';
import Plus from 'lucide-react/dist/esm/icons/plus';
import Send from 'lucide-react/dist/esm/icons/send';
import X from 'lucide-react/dist/esm/icons/x';
import type { ReviewSource, ReviewSuggestion } from '@/types';

const SOURCE_OPTIONS: { value: ReviewSource; label: string }[] = [
  { value: 'studyholic', label: '스터디홀릭' },
  { value: 'learns', label: '런즈' },
  { value: 'naver_blog', label: '네이버 블로그' },
  { value: 'naver_cafe', label: '네이버 카페' },
  { value: 'google', label: '웹사이트' },
  { value: 'other', label: '기타' },
];

interface ReviewSuggestionModalProps {
  isOpen: boolean;
  onClose: () => void;
  kindergartenId: string;
  type: 'add' | 'delete';
  reviewId?: string;
  reviewTitle?: string;
}

export function ReviewSuggestionModal(props: ReviewSuggestionModalProps) {
  if (!props.isOpen) return null;
  // The exported site has no POST handler. Use the in-app form only on an API-enabled host.
  return process.env.NEXT_PUBLIC_REVIEW_SUGGESTIONS_API === 'enabled'
    ? <ServerSuggestion {...props} />
    : <ExternalSuggestion {...props} />;
}

function ExternalSuggestion({ onClose, kindergartenId, type, reviewId, reviewTitle }: ReviewSuggestionModalProps) {
  const school = useKindergartenStore(state => state.getByKindercode(kindergartenId));
  const add = type === 'add';
  const href = add ? submissionLink(kindergartenId, school?.name ?? '') : correctionDraft(kindergartenId, reviewId);
  return (
    <ActionDialog title={add ? '후기 추가 제안' : '후기 정정·삭제 요청'} onClose={onClose}>
      <p className="font-bold">{school?.name}</p>
      {add ? (
        <p>제보 양식을 열면 유치원 이름과 기관 코드가 Google Forms에 전달돼요. 원문 링크를 확인하고 양식에서 직접 제출해 주세요.</p>
      ) : (
        <>
          <p className="break-words">{reviewTitle}</p>
          <p>메일 앱에 기관 코드와 후기 코드만 미리 채워요. 사유를 적고 받는 주소를 확인한 후 직접 보내 주세요.</p>
        </>
      )}
      <p>아이의 이름이나 연락처, 사진 등 개인정보는 적지 마세요.</p>
      {href && <a className="block min-h-11 rounded-xl bg-emerald-800 p-3 text-center font-semibold text-white"
        href={href} target={add ? '_blank' : undefined} rel="noopener noreferrer">
        {add ? 'Google 제보 양식 열기 (새 창)' : '메일 앱에서 정정 요청 작성'}
      </a>}
      <details className="break-words text-stone-600">
        <summary className="cursor-pointer py-3">열리지 않을 때 문의 방법</summary>
        <p>{correctionContact}로 기관 코드 {kindergartenId}{!add && reviewId ? '와 후기 코드 ' + reviewId : ''}를 알려 주세요.</p>
      </details>
    </ActionDialog>
  );
}

function ServerSuggestion({
  isOpen,
  onClose,
  kindergartenId,
  type,
  reviewId,
  reviewTitle,
}: ReviewSuggestionModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [source, setSource] = useState<ReviewSource>('naver_blog');
  const [reason, setReason] = useState('');
  const [email, setEmail] = useState('');

  const resetForm = () => {
    setUrl('');
    setTitle('');
    setSource('naver_blog');
    setReason('');
    setEmail('');
    setError(null);
    setSuccess(false);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      const payload: ReviewSuggestion = type === 'add'
        ? {
            type: 'add',
            kindergartenId,
            url,
            title,
            source,
            submitterEmail: email || undefined,
          }
        : {
            type: 'delete',
            kindergartenId,
            reviewId: reviewId!,
            reason,
            submitterEmail: email || undefined,
          };

      const response = await fetch('/api/review-suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('제안 접수에 연결할 수 없어요. 입력하신 내용을 확인하고 다시 시도해 주세요.');
      }
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || '제출 중 오류가 발생했습니다.');
      }

      setSuccess(true);
      setTimeout(() => {
        handleClose();
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={handleClose}
      />

      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-xl overflow-hidden">
        <div className={`px-5 py-4 flex items-center justify-between ${
          type === 'add' ? 'bg-emerald-50' : 'bg-amber-50'
        }`}>
          <div className="flex items-center gap-2">
            {type === 'add' ? (
              <Plus className="w-5 h-5 text-emerald-600" />
            ) : (
              <Flag className="w-5 h-5 text-amber-600" />
            )}
            <h3 className={`font-bold ${
              type === 'add' ? 'text-emerald-900' : 'text-amber-900'
            }`}>
              {type === 'add' ? '후기 추가 제안' : '후기 정정·삭제 요청'}
            </h3>
          </div>
          <button
            onClick={handleClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/10 transition-colors"
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {success ? (
            <div className="py-8 text-center">
              <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <Send className="w-6 h-6 text-emerald-600" />
              </div>
              <p className="font-semibold text-gray-900">제안이 접수되었습니다!</p>
              <p className="text-sm text-gray-500 mt-1">검토 후 반영됩니다.</p>
            </div>
          ) : (
            <>
              {type === 'add' ? (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      후기 URL <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="url"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="https://blog.naver.com/..."
                      required
                      className="w-full px-3 py-3 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      후기 제목 <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="후기 글 제목을 입력하세요"
                      required
                      maxLength={200}
                      className="w-full px-3 py-3 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      출처 <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={source}
                      onChange={(e) => setSource(e.target.value as ReviewSource)}
                      className="w-full px-3 py-3 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                    >
                      {SOURCE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              ) : (
                <>
                  <div className="p-3 bg-gray-50 rounded-lg">
                    <p className="text-sm text-gray-600">정정·삭제 요청 대상</p>
                    <p className="font-medium text-gray-900 line-clamp-2">{reviewTitle}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      정정 내용이나 삭제 사유 <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="예를 들어 다른 동네의 동명 유치원에 대한 글이라면 알려주세요."
                      required
                      rows={3}
                      className="w-full px-3 py-3 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent resize-none"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  이메일 (선택)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="답변받을 이메일 주소"
                  className="w-full px-3 py-3 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-400 focus:border-transparent"
                />
                <p className="text-xs text-gray-400 mt-1">
                  답변을 원할 때만 입력하세요. 제출한 제안과 선택한 이메일은 운영자가 검토하며
                  요청 횟수 제한을 위해 IP 주소를 함께 저장해요. 아이 이름이나 연락처는 본문에 쓰지 마세요.
                </p>
              </div>

              {error && (
                <div className="p-3 bg-red-50 rounded-lg">
                  <p className="text-sm text-red-600">{error}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className={`w-full py-3 rounded-xl font-bold text-white transition-colors flex items-center justify-center gap-2 ${
                  type === 'add'
                    ? 'bg-emerald-500 hover:bg-emerald-600 disabled:bg-emerald-300'
                    : 'bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300'
                }`}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    제출 중...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    제안 제출하기
                  </>
                )}
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
