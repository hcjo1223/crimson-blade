/**
 * 실기기 점검용 주소 옵션 (Device Test Params). 주소에 붙였을 때만 켜지고, 평소 플레이에는 영향이 없습니다.
 *
 *  - `?fps=1` : 화면 오른쪽, HUD 바로 아래에 프레임 측정기(FpsMeter)를 띄웁니다.
 *  - `?ch=N`  : 런을 제N장 출진 직전 객잔에서 시작합니다(2 이상, 마지막 장으로 잘림).
 *               이 "테스트 런"에서는 주인공이 쓰러지지 않고, 명성·도감 등 영구 메타가 저장되지 않습니다.
 *
 * 둘은 함께 쓸 수 있습니다: `?ch=9&fps=1`.
 * 페이지 로드 시 한 번만 읽습니다(순수 TS, 상위 모듈 import 금지).
 */
export interface TestParams {
  /** `?fps=1` */
  readonly showFps: boolean;
  /** `?ch=N` (N ≥ 2), 아니면 null. 마지막 장 상한은 사용하는 쪽(store)에서 자릅니다. */
  readonly startChapter: number | null;
}

function readTestParams(): TestParams {
  if (typeof window === 'undefined' || !window.location) {
    return { showFps: false, startChapter: null };
  }
  const query = new URLSearchParams(window.location.search);
  const showFps = query.get('fps') === '1';
  const rawChapter = Number.parseInt(query.get('ch') ?? '', 10);
  const startChapter = Number.isFinite(rawChapter) && rawChapter >= 2 ? rawChapter : null;
  return { showFps, startChapter };
}

export const TEST_PARAMS: TestParams = readTestParams();

/** 테스트 런(`?ch=N`)인지 여부 — 쓰러지지 않음 · 메타 저장 안 함. */
export const IS_TEST_RUN = TEST_PARAMS.startChapter !== null;
