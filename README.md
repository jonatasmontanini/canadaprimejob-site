# Site Canada Prime Job

Tudo em `site/` vai para o ar em https://canadaprimejob.com.
Cada push na branch `main` publica sozinho no Cloudflare Pages (projeto `canadaprimejob`) pelo workflow `.github/workflows/deploy.yml`.

Segredos do repositório (Settings > Secrets and variables > Actions):
- `CLOUDFLARE_API_TOKEN`: token com permissão "Cloudflare Pages: Edit"
- `CLOUDFLARE_ACCOUNT_ID`: 2c4179de27e46c91944514dbb37ded1e
