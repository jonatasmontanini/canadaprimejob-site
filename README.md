# Site Canada Prime Job

Tudo em `site/` vai para o ar em https://canadaprimejob.com.
Cada push na branch `main` publica sozinho no Cloudflare Pages (projeto `canadaprimejob`) pelo workflow `.github/workflows/deploy.yml`.

Segredos do repositório (Settings > Secrets and variables > Actions):
- `CLOUDFLARE_API_TOKEN`: token com permissão "Cloudflare Pages: Edit"

## Páginas

- `site/index.html`: página inicial com o diagnóstico de 8 perguntas. Editada direto.
- `site/js/trilha.js`: perguntas, nota estimada, cidades, trilha e notas de corte. Usado pela página inicial e pelo app.
- `site/ebooks.html`, `cidades.html`, `cursos.html`, `escolas.html`, `salarios.html`, `site/css/guia.css` e `site/js/guia.js`: gerados. Edite `fonte/guia.html` e rode `python3 -I fonte/gerar_paginas.py`.
