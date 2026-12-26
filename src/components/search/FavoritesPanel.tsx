'use client';

import { useState, useMemo, useCallback, useRef } from 'react';
import { useOverlayFocus } from '@/hooks/useOverlayFocus';
import { useRouter } from 'next/navigation';
import Heart from 'lucide-react/dist/esm/icons/heart';
import X from 'lucide-react/dist/esm/icons/x';
import Trash2 from 'lucide-react/dist/esm/icons/trash-2';
import ChevronDown from 'lucide-react/dist/esm/icons/chevron-down';
import CheckSquare from 'lucide-react/dist/esm/icons/check-square';
import Square from 'lucide-react/dist/esm/icons/square';
import Plus from 'lucide-react/dist/esm/icons/plus';
import Check from 'lucide-react/dist/esm/icons/check';
import type { Kindergarten } from '@/types';
import {
  useFavoriteStore,
  useCompareStore,
  useKindergartenStore,
  useSearchStore,
  useUIStore,
  MAX_COMPARE_ITEMS,
  type FavoriteItem,
} from '@/stores';
import { UndoComparison } from '@/components/compare/ReplacementDialog';
import { useFavoriteKindergartens, useFavoriteKindergarten } from '@/hooks';
import { transformToKindergarten } from '@/lib/transforms';
import { KindergartenDetailPanel } from './KindergartenDetailPanel';
import { TYPE_STYLES } from '@/lib/constants';

/** 정렬 옵션 타입 */
type FavoriteSortOption = 'recent' | 'distance' | 'capacity';

/** 정렬 옵션 라벨 */
const SORT_LABELS: Record<FavoriteSortOption, string> = {
  recent: '최신순',
  distance: '거리순',
  capacity: '정원순',
};

interface FavoritesPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export function FavoritesPanel({ isOpen, onClose }: FavoritesPanelProps) {
  const router = useRouter();
  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const { items, removeItem, clearAll } = useFavoriteStore();
  const showToast = useUIStore((state) => state.showToast);
  const { requestAdd: addToCompare, removeItem: removeFromCompare, setItems, isInCompare, canAdd: canAddToCompare } = useCompareStore();

  // 상세보기 상태
  const [detailKindercode, setDetailKindercode] = useState<string | null>(null);

  // 정렬 상태
  const [sortOption, setSortOption] = useState<FavoriteSortOption>('recent');
  const [isSortDropdownOpen, setIsSortDropdownOpen] = useState(false);

  // 선택 모드 상태
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());

  // 전체 유치원 데이터 조회 (정렬용)
  const kindergartensMap = useFavoriteKindergartens(items);

  // 상세보기용 유치원 데이터
  const { kindergarten: detailKindergarten } = useFavoriteKindergarten(detailKindercode);

  useOverlayFocus({
    active: isOpen && !detailKindergarten, containerRef: panel, initialFocusRef: closeButton, onClose,
  });

  // 정렬된 아이템
  const sortedItems = useMemo(() => {
    switch (sortOption) {
      case 'recent':
        return items.toSorted((a, b) => b.addedAt - a.addedAt);
      case 'distance': {
        return items.toSorted((a, b) => {
          const kA = kindergartensMap.get(a.kindercode);
          const kB = kindergartensMap.get(b.kindercode);
          return (kA?.distance ?? 999) - (kB?.distance ?? 999);
        });
      }
      case 'capacity': {
        return items.toSorted((a, b) => {
          const kA = kindergartensMap.get(a.kindercode);
          const kB = kindergartensMap.get(b.kindercode);
          return (kB?.capacity ?? 0) - (kA?.capacity ?? 0);
        });
      }
      default:
        return items;
    }
  }, [items, sortOption, kindergartensMap]);

  // 핸들러
  const handleRemove = (kindercode: string) => {
    removeItem(kindercode);
    const next = new Set(selectedItems);
    next.delete(kindercode);
    setSelectedItems(next);
  };

  const handleClearAll = () => {
    if (!confirm('찜한 유치원을 모두 삭제할까요?')) return;
    clearAll();
    setSelectedItems(new Set());
    setIsSelectMode(false);
    showToast('모두 삭제했어요', 'success');
  };

  const handleCardClick = (kindercode: string) => {
    if (isSelectMode) {
      handleToggleSelect(kindercode);
    } else if (kindergartensMap.has(kindercode)) {
      setDetailKindercode(kindercode);
    }
  };

  const handleDetailClose = () => {
    setDetailKindercode(null);
  };

  const handleAddToCompare = (kindercode: string) => {
    const kindergarten = kindergartensMap.get(kindercode);
    if (kindergarten) {
      addToCompare(kindergarten);
    } else {
      showToast('기관 자료를 확인할 수 없어요. 목록을 갱신해 주세요.', 'error');
    }
  };

  // 상세 패널에서 비교함 토글
  const handleDetailCompareToggle = () => {
    if (!detailKindercode || !detailKindergarten) return;

    if (isInCompare(detailKindercode)) {
      removeFromCompare(detailKindercode);
    } else {
      addToCompare(detailKindergarten);
    }
  };

  // 선택 모드 토글
  const handleToggleSelectMode = () => {
    if (isSelectMode) {
      setSelectedItems(new Set());
    }
    setIsSelectMode(!isSelectMode);
  };

  // 아이템 선택 토글
  const handleToggleSelect = (kindercode: string) => {
    const newSelected = new Set(selectedItems);
    if (newSelected.has(kindercode)) {
      newSelected.delete(kindercode);
    } else if (newSelected.size < MAX_COMPARE_ITEMS) {
      newSelected.add(kindercode);
    } else {
      showToast('최대 3개까지 선택할 수 있어요', 'error');
    }
    setSelectedItems(newSelected);
  };

  // 선택된 아이템으로 비교함을 교체 후 비교 페이지로 이동
  const handleBulkCompare = useCallback(() => {
    const kindergartenStore = useKindergartenStore.getState();
    const location = useSearchStore.getState().location;

    // 선택한 항목들을 Kindergarten 객체로 변환
    const kindergartens: Kindergarten[] = [];
    selectedItems.forEach((kindercode) => {
      const raw = kindergartenStore.getByKindercode(kindercode);
      if (raw) {
        kindergartens.push(transformToKindergarten(raw, location ?? undefined));
      }
    });

    if (!kindergartens.length || kindergartens.length !== selectedItems.size) {
      showToast('현재 공시에서 확인할 수 없는 원이 있어 목록을 유지했어요.', 'error');
      return;
    }
    const previous = useCompareStore.getState().items;
    const removed = previous.filter(item => !selectedItems.has(item.kindercode));
    if (removed.length && !window.confirm('비교 목록에서 ' + removed.map(item => item.name).join(', ') + '을 빼고 선택한 원으로 바꿀까요?')) return;
    setItems(kindergartens, true);

    setSelectedItems(new Set());
    setIsSelectMode(false);
    onClose();
    router.push('/compare');
  }, [selectedItems, setItems, onClose, router, showToast]);

  // 선택 취소
  const handleCancelSelect = () => {
    setSelectedItems(new Set());
    setIsSelectMode(false);
  };

  if (!isOpen) return null;

  // 상세보기 모드
  if (detailKindercode && detailKindergarten) {
    return (
      <>
        {/* Backdrop */}
        <div
          className="fixed inset-0 bg-black/30 z-40"
          onClick={handleDetailClose}
        />
        <KindergartenDetailPanel
          kindergarten={detailKindergarten}
          onClose={handleDetailClose}
          onCompareToggle={handleDetailCompareToggle}
          isInCompare={isInCompare(detailKindercode)}
          canAddToCompare={canAddToCompare()}
        />
      </>
    );
  }

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/30 z-40"
        onClick={onClose}
      />

      {/* Panel */}
      <div ref={panel} role="dialog" aria-modal="true" aria-label="찜한 목록" className="fixed safe-inset-y right-0 w-full max-w-md bg-white shadow-2xl z-50 flex flex-col animate-slide-in-right">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 bg-white/80 backdrop-blur-md sticky top-0 z-10">
          <div className="flex items-center gap-2">
            <Heart className="w-5 h-5 text-red-500 fill-red-500" />
            <h2 className="text-lg font-bold text-gray-900">
              찜한 목록
              {items.length > 0 ? (
                <span className="ml-2 text-sm font-normal text-gray-500">
                  {items.length}개
                </span>
              ) : null}
            </h2>
          </div>
          <button
            onClick={onClose}
            ref={closeButton}
            aria-label="찜한 목록 닫기"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-500 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 px-5 py-2 text-xs leading-relaxed text-slate-700">
          <p>찜은 나중에 다시 볼 곳, 비교는 지금 차이를 볼 세 곳까지 담아요.</p>
          <UndoComparison />
        </div>
        {items.length > 0 ? (
          <div className="px-5 py-3 border-b border-gray-100 bg-white flex items-center justify-between">
            {isSelectMode ? (
              // 선택 모드 헤더
              <>
                <span className="text-sm font-medium text-gray-700">
                  {selectedItems.size}개 선택됨
                </span>
                <button
                  onClick={handleCancelSelect}
                  className="text-sm text-gray-500 hover:text-gray-700"
                >
                  선택 취소
                </button>
              </>
            ) : (
              // 기본 모드 헤더
              <>
                {/* 정렬 드롭다운 */}
                <div className="relative">
                  <button
                    onClick={() => setIsSortDropdownOpen(!isSortDropdownOpen)}
                    className="flex items-center gap-1.5 text-sm text-gray-700 hover:text-gray-900 px-3 py-1.5 rounded-lg hover:bg-gray-100 transition-colors"
                  >
                    {SORT_LABELS[sortOption]}
                    <ChevronDown className={`w-4 h-4 transition-transform ${isSortDropdownOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {isSortDropdownOpen ? (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setIsSortDropdownOpen(false)}
                      />
                      <div className="absolute left-0 top-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg z-20 min-w-[100px]">
                        {(Object.entries(SORT_LABELS) as [FavoriteSortOption, string][]).map(
                          ([key, label]) => (
                            <button
                              key={key}
                              onClick={() => {
                                setSortOption(key);
                                setIsSortDropdownOpen(false);
                              }}
                              className={`w-full px-3 py-2 text-sm text-left hover:bg-gray-50 first:rounded-t-lg last:rounded-b-lg ${
                                sortOption === key
                                  ? 'text-emerald-600 font-medium'
                                  : 'text-gray-700'
                              }`}
                            >
                              {label}
                            </button>
                          )
                        )}
                      </div>
                    </>
                  ) : null}
                </div>

                {/* 선택 모드 버튼 */}
                <button
                  onClick={handleToggleSelectMode}
                  className="flex items-center gap-1.5 text-sm text-emerald-600 hover:text-emerald-700 px-3 py-1.5 rounded-lg hover:bg-emerald-50 transition-colors"
                >
                  <CheckSquare className="w-4 h-4" />
                  선택하여 비교
                </button>
              </>
            )}
          </div>
        ) : null}

        {/* Content */}
        <div className="flex-1 overflow-y-auto bg-gray-50">
          {/* 빈 상태 UI */}
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full p-8 text-center">
              <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                <Heart className="w-8 h-8 text-gray-300" />
              </div>
              <p className="text-gray-500 font-medium mb-2">아직 찜한 유치원이 없어요</p>
              <p className="text-sm text-gray-400 mb-6 leading-relaxed">
                검색 결과에서 유치원 카드 오른쪽의 ♡를 눌러<br />저장하세요
              </p>
              <button
                onClick={onClose}
                className="rounded-xl bg-[var(--brand-leaf)] px-6 py-3 text-sm font-bold text-white shadow-[0_18px_36px_rgba(78,169,109,0.24)] transition-colors hover:bg-[var(--brand-leaf-deep)] active:scale-[0.98]"
              >
                유치원 찾으러 가기
              </button>
            </div>
          ) : (
            <div className="p-4 space-y-3">
              {sortedItems.map((item) => {
                const kindergarten = kindergartensMap.get(item.kindercode);
                const inCompare = isInCompare(item.kindercode);
                const canAdd = canAddToCompare();
                const isSelected = selectedItems.has(item.kindercode);
                const canSelect = selectedItems.size < MAX_COMPARE_ITEMS || isSelected;

                return (
                  <FavoriteItemCard
                    key={item.kindercode}
                    item={item}
                    kindergarten={kindergarten}
                    onRemove={handleRemove}
                    onClick={handleCardClick}
                    onAddToCompare={handleAddToCompare}
                    onRemoveFromCompare={removeFromCompare}
                    isInCompare={inCompare}
                    canAddToCompare={canAdd}
                    isSelectMode={isSelectMode}
                    isSelected={isSelected}
                    onToggleSelect={handleToggleSelect}
                    canSelect={canSelect}
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 ? (
          <div className="p-4 border-t border-gray-200 bg-white">
            {isSelectMode ? (
              // 선택 모드: 비교하기 버튼
              <button
                onClick={handleBulkCompare}
                disabled={selectedItems.size === 0}
                className={`w-full py-3 rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2 ${
                  selectedItems.size > 0
                    ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                    : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                }`}
              >
                <Plus className="w-4 h-4" />
                선택한 {selectedItems.size}개 비교하기
              </button>
            ) : (
              // 기본 모드: 모두 삭제 버튼
              <button
                onClick={handleClearAll}
                className="w-full py-3 rounded-xl font-medium text-sm text-red-500 bg-red-50 hover:bg-red-100 transition-colors flex items-center justify-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                모두 삭제
              </button>
            )}
          </div>
        ) : null}
      </div>
    </>
  );
}

interface FavoriteItemCardProps {
  item: FavoriteItem;
  kindergarten: Kindergarten | undefined;
  onRemove: (kindercode: string) => void;
  onClick: (kindercode: string) => void;
  onAddToCompare: (kindercode: string) => void;
  onRemoveFromCompare: (kindercode: string) => void;
  isInCompare: boolean;
  canAddToCompare: boolean;
  isSelectMode: boolean;
  isSelected: boolean;
  onToggleSelect: (kindercode: string) => void;
  canSelect: boolean;
}

function FavoriteItemCard({
  item,
  kindergarten,
  onRemove,
  onClick,
  onAddToCompare,
  onRemoveFromCompare,
  isInCompare,
  canAddToCompare,
  isSelectMode,
  isSelected,
  onToggleSelect,
  canSelect,
}: FavoriteItemCardProps) {
  const typeStyle = TYPE_STYLES[item.type];

  const handleCompareClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isInCompare) {
      onRemoveFromCompare(item.kindercode);
    } else {
      onAddToCompare(item.kindercode);
    }
  };

  const handleRemoveClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onRemove(item.kindercode);
  };

  const handleSelectClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (canSelect) {
      onToggleSelect(item.kindercode);
    }
  };

  return (
    <div
      onClick={() => onClick(item.kindercode)}
      className={`bg-white rounded-xl p-4 border shadow-sm cursor-pointer transition-all hover:shadow-md ${
        isSelected
          ? 'border-emerald-300 ring-2 ring-emerald-100'
          : 'border-gray-100 hover:border-gray-200'
      }`}
    >
      <div className="flex items-start gap-3">
        {/* 선택 모드: 체크박스 */}
        {isSelectMode ? (
          <button
            onClick={handleSelectClick}
            aria-label={item.name + " 선택"}
            aria-pressed={isSelected}
            disabled={!canSelect}
            className={`flex-shrink-0 min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors ${
              isSelected
                ? 'text-emerald-500'
                : canSelect
                ? 'text-gray-300 hover:text-emerald-400'
                : 'text-gray-200 cursor-not-allowed'
            }`}
          >
            {isSelected ? (
              <CheckSquare className="w-5 h-5" />
            ) : (
              <Square className="w-5 h-5" />
            )}
          </button>
        ) : null}

        {/* 카드 내용 */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${typeStyle.className}`}>
              {typeStyle.label}
            </span>
            {/* 거리 표시 */}
            {kindergarten && kindergarten.distance >= 0 ? (
              <span className="text-[11px] text-gray-400">
                {kindergarten.distance.toFixed(1)}km
              </span>
            ) : null}
          </div>
          <h3 className="font-bold text-gray-900 text-base line-clamp-2">
            {isSelectMode ? item.name : (
              <button className="min-h-11 text-left" onClick={event => { event.stopPropagation(); onClick(item.kindercode); }}>
                {item.name}
              </button>
            )}
          </h3>
          <p className="text-xs text-gray-400 mt-1 line-clamp-2">
            {item.address}
          </p>

          {/* 비교하기 버튼 (선택 모드가 아닐 때만) */}
          {!isSelectMode ? (
            <button
              onClick={handleCompareClick}
              className={`mt-3 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1 ${
                isInCompare
                  ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                  : canAddToCompare
                  ? 'bg-gray-100 text-gray-600 hover:bg-emerald-50 hover:text-emerald-600'
                  : 'bg-emerald-50 text-emerald-800'
              }`}
              title={
                !canAddToCompare && !isInCompare
                  ? '비교할 원 교체하기'
                  : undefined
              }
            >
              {isInCompare ? (
                <>
                  <Check className="w-3 h-3" />
                  비교 목록에서 빼기
                </>
              ) : (
                <>
                  <Plus className="w-3 h-3" />
                  {canAddToCompare ? '비교하기' : '교체하기'}
                </>
              )}
            </button>
          ) : null}
        </div>

        {/* 찜 해제 버튼 */}
        <button
          onClick={handleRemoveClick}
          className="flex-shrink-0 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-red-50 text-red-500 transition-colors"
          title="찜 해제"
        >
          <Heart className="w-5 h-5 fill-red-500" />
        </button>
      </div>
    </div>
  );
}
