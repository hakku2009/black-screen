# BLACKSCREEN // SIGNAL

브라우저에서 작동하는 블랙스크린 노이즈 / 화면 파손 효과입니다. 외부 라이브러리, 이미지, 사운드 파일 없이 HTML/CSS/Canvas/Web Audio API만 사용합니다.

## 조작키

- **F**: TV 신호 노이즈 효과 실행
- **G**: 화면 유리 파손 효과 + 합성 사운드 실행
- **ESC**: 모든 효과 초기화

효과는 서로 독립적으로 실행됩니다. 화면 파손 효과가 끝나면 검은 화면으로 돌아옵니다. 노이즈는 ESC를 누를 때까지 유지됩니다.

## GitHub 업로드

1. 압축을 풀고 `index.html`, `style.css`, `script.js`, `README.md`, `render.yaml`을 저장소 최상위에 업로드합니다.
2. GitHub 저장소를 생성하고 파일을 push 합니다.

## Render 배포

1. Render 대시보드에서 **New + → Static Site** 선택
2. GitHub 저장소 연결
3. Build Command는 비워두거나 입력하지 않습니다.
4. Publish Directory에 `.` 입력
5. **Create Static Site** 클릭

`render.yaml`을 사용하는 경우 Render Blueprint로 저장소를 연결해도 됩니다.

## 참고

- 브라우저의 자동재생 정책 때문에 사운드는 첫 키 입력 이후 재생됩니다.
- F와 G 키는 입력창에 포커스가 없는 일반 페이지 상태에서 사용하세요.
- 전체 화면은 브라우저의 전체 화면 기능(F11)으로 전환할 수 있습니다.
