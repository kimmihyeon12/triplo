import { describe, expect, it } from 'vitest';
import { kakaoQuery, mapQuery } from './map-links';

describe('map-links', () => {
  it('네이버 검색어는 이름과 주소 전체를 쓴다', () => {
    expect(mapQuery('화성행궁', '경기 수원시 팔달구 정조로 825')).toBe('화성행궁 경기 수원시 팔달구 정조로 825');
  });

  it('카카오 검색어는 이름에 시·군·구만 붙인다', () => {
    // 카카오맵 앱은 도로명·번지가 섞이면 결과가 없다(2026-11-30 에뮬레이터 확인).
    expect(kakaoQuery('화성행궁', '경기 수원시 팔달구 정조로 825')).toBe('화성행궁 수원시 팔달구');
    expect(kakaoQuery('해운대 호텔', '부산광역시 해운대구 해운대해변로 264')).toBe('해운대 호텔 부산광역시 해운대구');
    expect(kakaoQuery('명화식육식당', '광주 동구 남문로 123-4')).toBe('명화식육식당 동구');
    expect(kakaoQuery('카페', '경기 수원시 팔달구 남창동 6-2')).toBe('카페 수원시 팔달구');
  });

  it('주소에서 시·군·구를 찾지 못하면 이름만 쓴다', () => {
    expect(kakaoQuery('화성행궁', '')).toBe('화성행궁');
    expect(kakaoQuery('화성행궁', '정조로 825')).toBe('화성행궁');
  });
});
