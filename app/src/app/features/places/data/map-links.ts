/**
 * 좌표가 없는 알파에서는 이름·주소 검색 링크만 제공한다.
 * 실제 앱 스킴·좌표 전달은 장소 연동 후 별도 검증한다.
 */
export function naverSearchUrl(query: string): string {
  return `https://map.naver.com/p/search/${encodeURIComponent(query)}`;
}

export function kakaoSearchUrl(query: string): string {
  return `https://map.kakao.com/?q=${encodeURIComponent(query)}`;
}

export function mapQuery(name: string, address: string): string {
  return [name.trim(), address.trim()].filter(Boolean).join(' ');
}

/**
 * 카카오맵 검색어. 카카오맵 앱은 '화성행궁 경기 수원시 팔달구 정조로 825'처럼 도로명·번지가
 * 섞이면 결과가 없고 '화성행궁 수원시 팔달구'는 찾는다(2026-11-30 에뮬레이터 확인).
 * 그래서 주소에서 시·군·구만 남겨 이름 뒤에 붙인다. 네이버는 주소 전체로도 찾아 mapQuery를 쓴다.
 */
export function kakaoQuery(name: string, address: string): string {
  const area = address
    .trim()
    .split(/\s+/)
    .filter((part) => /^[가-힣]+(시|군|구)$/.test(part));
  return mapQuery(name, area.join(' '));
}
