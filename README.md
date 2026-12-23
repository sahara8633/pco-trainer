# PCO 연습장

테트리스 퍼펙트 클리어 오프너(PCO) 연습용 정적 사이트입니다. 서버도 설치할 것도 없습니다.

바로 하기: https://sahara8633.github.io/pco-trainer/

## 실행

`index.html`을 더블클릭해 브라우저로 엽니다. 정적 호스팅에 폴더째 올려도 됩니다.

## 개발 (Node 20 이상)

    node --test            # 자동 테스트
    node tools/build.js    # 해법을 다시 계산해 data/에 저장

## 구성

- `js/engine.js` 게임 규칙(SRS, 7-bag, 홀드). 화면과 무관해 테스트와 탐색이 함께 씁니다.
- `js/pco.js` 기준 모양과 쌓기 순서 분석
- `tools/solver.js` 해법 탐색
- `data/solutions.json` 계산 결과. `solutions.js`는 `file://`에서 읽기 위한 같은 내용의 사본입니다.
- `js/practice.js`, `js/cases.js`, `js/stack.js` 세 탭. `js/play.js`는 공용 플레이 화면과 키 입력, `js/viewer.js`는 해법 그림과 재생입니다.

설정과 기록은 브라우저의 localStorage(`pco.settings`, `pco.records2`)에 저장됩니다.
