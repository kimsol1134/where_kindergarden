const aliases = Object.entries({
  서울특별시: '서울', 서울시: '서울', 부산광역시: '부산', 대구광역시: '대구', 인천광역시: '인천',
  대전광역시: '대전', 울산광역시: '울산', 광주광역시: '광주', 경기도: '경기', 세종특별자치시: '세종',
  제주특별자치도: '제주', 제주도: '제주', 전북특별자치도: '전북', 전라북도: '전북', 전라남도: '전남',
  강원특별자치도: '강원', 강원도: '강원', 경상북도: '경북', 경상남도: '경남', 충청북도: '충북', 충청남도: '충남',
});

export function abbreviateRegion(value: string) {
  for (const [from, to] of aliases) if (value.startsWith(from)) return to + value.slice(from.length);
  return value;
}
