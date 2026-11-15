# Upload protegido de imagens GRAÇA

Este Cloudflare Worker assina cada envio para o Cloudinary no servidor. A loja envia o token Firebase do administrador e a imagem; o Worker valida a assinatura do token, o e-mail confirmado, a autorização em `admins/{uid}` ou a custom claim `admin: true`, o tipo e o limite de 5 MB. O segredo do Cloudinary nunca é colocado no site.

## Configuração na conta do proprietário

1. O Cloud name da nova conta está definido como `mbqlrwfy` em `cloudinary-worker/wrangler.toml` e `cloudinary-config.js`. Gere uma API Key e um API Secret novos depois de revogar os que foram compartilhados por chat.
2. Instale e autentique o Wrangler na sua máquina com sua conta Cloudflare: `npx wrangler@latest login`.
3. Configure apenas a API Key e o API Secret novos como segredos do Worker, sem colocá-los no `wrangler.toml`:

   ```powershell
   npx wrangler@latest secret put CLOUDINARY_API_KEY --config cloudinary-worker/wrangler.toml
   npx wrangler@latest secret put CLOUDINARY_API_SECRET --config cloudinary-worker/wrangler.toml
   ```

4. Publique: `npx wrangler@latest deploy --config cloudinary-worker/wrangler.toml`.
5. O Worker já publicado para esta loja usa `https://graca-cloudinary-upload.amadeusoliveira2005.workers.dev/upload`. O site contém essa URL como padrão; o painel administrativo também permite confirmá-la ou substituí-la.
6. Faça um envio de teste com uma imagem sem dados pessoais. Confira a URL no Cloudinary e no documento `products/{id}` no Firestore.

O Worker permite somente os domínios enumerados em `ALLOWED_ORIGINS`. Ao usar outro domínio publicado ou endereço local, atualize essa lista antes de publicar o Worker. O projeto Firebase deve permitir o login anônimo para reservas; para o upload, o administrador precisa usar e-mail/senha e confirmar o e-mail.

Remover a foto no editor remove a referência do produto; não apaga o ativo do Cloudinary. A exclusão do arquivo remoto não faz parte deste endpoint. A API Secret que foi compartilhada anteriormente deve ser rotacionada antes de configurar o Worker; cadastre o novo valor diretamente como segredo do Cloudflare, sem colocá-lo no chat, site ou GitHub.
