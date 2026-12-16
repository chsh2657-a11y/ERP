# 폰트

`NotoSansKR-Regular.ttf`, `NotoSansKR-Bold.ttf` — Google Fonts 의 Noto Sans KR(SIL Open Font License 1.1)을
한글 완성형(U+AC00–D7A3)·라틴·기호 범위로 서브셋한 파일입니다. 브라우저 PDF 생성(@react-pdf/renderer)에서 사이트 주소(/fonts/…)로 불러옵니다.

재생성:

```bash
pip install fonttools
pyftsubset NotoSansKR-Regular.ttf --output-file=public/fonts/NotoSansKR-Regular.ttf \
  --unicodes="U+0020-007E,U+00A0-00FF,U+2000-206F,U+20A9,U+2100-215F,U+2190-21FF,U+2460-24FF,U+25A0-25FF,U+2600-26FF,U+3000-303F,U+3130-318F,U+AC00-D7A3,U+FF01-FFEF" \
  --layout-features='*' --no-hinting
```
