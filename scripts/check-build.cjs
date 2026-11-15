const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const publicDir = path.join(root, 'public');
const sourceFiles = ['app.js', 'admin-push.js', 'push-config.js', 'firebase.js', 'catalog-seed.js', 'cloudinary-config.js', 'dev-server.js', 'scripts/reservation-emulator-smoke.cjs', 'scripts/admin-push-test.cjs', 'scripts/push-worker-test.cjs', 'scripts/customers-test.cjs', 'cloudflare-push/src/index.js', 'cloudinary-worker/src/index.js'];
const hostingFiles = ['index.html', 'style.css', 'app.js', 'admin-push.js', 'push-config.js', 'firebase.js', 'catalog-seed.js', 'cloudinary-config.js', 'OneSignalSDKWorker.js', 'assets/graca-editorial-background.jfif', 'assets/graca-logo-transparent.png', 'assets/graca-slogan-oficial-anos-2000.jpg', 'assets/graca-modelo-hero.jpg', 'assets/graca-modelo-comunidade.jpg', 'assets/graca-story-gente-moda.jpg', 'assets/graca-story-consciencia.jpg', 'assets/graca-story-identidade.jpg', 'assets/graca-story-historia.jpg'];
const failed = [];
const fail = message => failed.push(message);
const ok = message => process.stdout.write(`OK ${message}.\n`);

fs.mkdirSync(publicDir, { recursive: true });
for (const file of hostingFiles) {
  const source = path.join(root, file);
  if (!fs.existsSync(source)) { fail(`arquivo de Hosting ausente: ${file}`); continue; }
  const destination = path.join(publicDir, file);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

for (const file of sourceFiles) {
  const result = spawnSync(process.execPath, ['--check', path.join(root, file)], { encoding: 'utf8' });
  if (result.status !== 0) fail(`sintaxe em ${file}: ${result.stderr || result.stdout}`);
  else ok(`sintaxe de ${file}`);
}

const jsonFiles = ['firebase.json', 'firestore.indexes.json', 'package.json'];
const json = {};
for (const file of jsonFiles) {
  try { json[file] = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')); ok(`JSON de ${file}`); }
  catch (error) { fail(`JSON inválido em ${file}: ${error.message}`); }
}
for (const file of hostingFiles) {
  const source = path.join(root, file), hosted = path.join(publicDir, file);
  if (fs.existsSync(source) && fs.existsSync(hosted) && !fs.readFileSync(source).equals(fs.readFileSync(hosted))) {
    fail(`cópia divergente do Hosting: ${file}`);
  }
}

const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const cloudinary = fs.readFileSync(path.join(root, 'cloudinary-config.js'), 'utf8');
const seed = fs.readFileSync(path.join(root, 'catalog-seed.js'), 'utf8');
const checks = [
  ['Firebase gratuito não depende de Functions nem de rotas pagas', !json['firebase.json']?.functions && !json['firebase.json']?.hosting?.rewrites && !/\/api\/(?:public|mercadopago)/.test(app)],
  ['reservas gravam pedido e trava de telefone na mesma transação', /transaction\.set\(orderRef,order\)/.test(app) && /reservationLimits',phoneDigits/.test(app) && /reservationCooldownWritten\(orderId, request\.resource\.data\.phone\)/.test(rules) && /getIdToken\(user,true\)/.test(app)],
  ['reservas limitam WhatsApp e identificador persistente do navegador por 30 segundos', /transaction\.set\(sessionLimitRef,\{deviceId:submissionDeviceId,lastOrderId:orderId,lastSubmittedAt:now\}\)/.test(app) && /const submissionDeviceId=getSubmissionDeviceId\(\)/.test(app) && /match \/reservationLimits/.test(rules) && /match \/reservationSessionLimits/.test(rules) && /reservationSessionCooldownWritten\(orderId, request\.resource\.data\.submissionDeviceId\)/.test(rules) && /duration\.value\(30, 's'\)/.test(rules)],
  ['contato limita e-mail e navegador entre sessões; comentários têm limite por conta verificada', /messageLimits',normalizedEmail/.test(app) && /messageSessionLimits',submissionDeviceId/.test(app) && /messageSessionCooldownWritten\(messageId, data\.submissionDeviceId\)/.test(rules) && /match \/messageSessionLimits/.test(rules) && /commentLimits',user\.uid/.test(app) && /match \/commentLimits/.test(rules) && /commentCooldownWritten\(data\.uid/.test(rules)],
	  ['redefinição manual exporta os dados e preserva clientes e administradores', /match \/orders\/[\s\S]*?allow delete: if isAdmin\(\);/.test(rules) && /preservedCollections:\['customers','admins'\]/.test(app) && /downloadSiteResetBackup/.test(app) && /confirmation!=='REDEFINIR SITE'/.test(app) && /reauthenticateWithCredential\(user,EmailAuthProvider\.credential/.test(app) && /match \/messages\/[\s\S]*?allow delete: if isAdmin\(\);/.test(rules)],
	  ['estoque pode ser ajustado por tamanho apenas por administradores', /function validStockBySize\([\s\S]*?data\.stockBySize\.keys\(\)\.hasAll\(data\.sizes\)/.test(rules) && /affectedKeys\(\)\.hasOnly\(\['stock', 'stockBySize', 'updatedAt'\]\)/.test(rules) && /allow update: if validStockAdjustment\(\)/.test(rules)],
  ['promoções do carrinho exigem cupom publicado e membro VIP ativo', /id="couponForm"/.test(app) && /applyCartCoupon/.test(app) && /function validOwnerCouponReservation[\s\S]*?isActiveVip\(\)/.test(rules) && /coupon\.status == 'published'/.test(rules)],
  ['VIP e configurações continuam limitados a membros e administradores', /match \/vipUsers\/[\s\S]*?allow list: if isAdmin\(\)/.test(rules) && /settingId == 'vip' && \(isAdmin\(\) \|\| isActiveVip\(\)\)/.test(rules)],
  ['e-mail confirmado libera VIP automaticamente somente para uma conta de cliente vinculada', /function isActiveVip\([\s\S]*?hasCustomerProfile\(request\.auth\.uid\)[\s\S]*?email_verified == true[\s\S]*?!exists\([\s\S]*?status == 'active'/.test(rules) && /allow create: if hasCustomerProfile\(uid\)[\s\S]*?isVerifiedVipMember\(uid\)[\s\S]*?status == 'active'/.test(rules) && /async function getVipMembership[\s\S]*?customers',user\.uid[\s\S]*?await setDoc\(reference,member\)/.test(app)],
  ['painel VIP usa uma ação alternável de remover/reativar', /data-next-status="\$\{member\.status==='active'\?'removed':'active'\}"/.test(app) && /member\.status==='active'\?'REMOVER VIP':'REATIVAR VIP'/.test(app) && !/BLOQUEAR/.test(app)],
  ['cupom remove espaços internos e informa quando ainda está como rascunho', /replace\(\/\\s\+\/g,''\)/.test(app) && /Este cupom está como rascunho/.test(app) && /Publique no painel antes de usar no carrinho/.test(app)],
  ['cupom novo é publicado por padrão para clientes VIP', /\$\{coupon\?'<option value="published">/.test(app)],
  ['cupons aceitam limite de usos e contabilizam reservas e vendas em transação atômica', /name="maxUses"/.test(app) && /function couponUsageLabel/.test(app) && /reservedUses:Number\(coupon\.reservedUses\|\|0\)\+1/.test(app) && /function validCouponReservationUpdate/.test(rules) && /couponCounted:true/.test(app) && /transaction\.update\(couponRef,[\s\S]*?transaction\.update\(orderRef/.test(app) && /getAfter\(orderPath\)[\s\S]*?orderAfter\.couponCode/.test(rules) && /getAfter\(couponPath\)[\s\S]*?lastReservationId == orderId/.test(rules)],
  ['soma do pedido é recalculada pelas regras com até seis itens', /function validReservationTotal\(data\)[\s\S]*?let subtotal[\s\S]*?items\[5\]\.quantity \* items\[5\]\.unitPriceCents/.test(rules)],
  ['retirada local é aceita sem campos de endereço obrigatórios', /data\.deliveryMethod == 'Retirada'[\s\S]*?data\.address\.keys\(\)\.size\(\) == 0/.test(rules) && /value="Retirada"/.test(app)],
  ['financeiro pode iniciar novo ciclo após senha e mantém os documentos originais', /reauthenticateWithCredential\(activeUser,EmailAuthProvider\.credential/.test(app) && /settings','finance/.test(app) && /function validFinanceBaseline/.test(rules) && /if\(financeBaselineAt&&closed<financeBaselineAt\)return false/.test(app)],
  ['pesquisa de clientes inclui contas, VIPs e passantes com pedidos', /function getAdminPassersby/.test(app) && /customer-directory-table/.test(app) && /getAdminCustomerDirectory/.test(app) && /adminVipSearch/.test(app)],
  ['link do WhatsApp e aviso de boas-vindas aparecem na conta e após retornar da confirmação', /vip-dashboard-card/.test(app) && /ABRIR GRUPO NO WHATSAPP/.test(app) && /Seu acesso à Comunidade VIP foi liberado!/.test(app) && /refreshVerificationOnReturn/.test(app)],
  ['formulário de contato confere o elemento antes de limpar', /const formElement=event\.currentTarget/.test(app) && /if\(!formElement\?\.reset\)/.test(app)],
  ['Cloudinary envia token admin ao Worker publicado, com fallback de URL, sem preset público', /uploadWorkerName: 'graca-cloudinary-upload'/.test(cloudinary) && /uploadWorkerEndpoint: 'https:\/\/graca-cloudinary-upload\.amadeusoliveira2005\.workers\.dev\/upload'/.test(cloudinary) && /saved\?\.exists\(\) \? saved\.data\(\)\.endpoint : CLOUDINARY_CONFIG\.uploadWorkerEndpoint/.test(app) && /Authorization:`Bearer \$\{token\}`/.test(app) && !/body\.append\('upload_preset'/.test(app) && /verifyFirebaseToken/.test(fs.readFileSync(path.join(root,'cloudinary-worker/src/index.js'),'utf8')) && /isAdmin\(claims, token, env\)/.test(fs.readFileSync(path.join(root,'cloudinary-worker/src/index.js'),'utf8')) && /validCloudinaryPublicId/.test(rules)],
  ['editor de produtos único explica o envio protegido sem instrução antiga de preset', (app.match(/productEditor = async function/g) || []).length === 1 && /URL segura devolvida pelo Worker/.test(app) && !/preset de upload fica visível no navegador/.test(app)],
  ['galeria aceita até cinco fotos e URLs HTTPS re-hospedadas no Cloudinary', /multiple/.test(app) && /gallery\.length\+files\.length>5/.test(app) && /body\.append\('sourceUrl',url\.href\)/.test(app) && /form\.get\('sourceUrl'\)/.test(fs.readFileSync(path.join(root,'cloudinary-worker/src/index.js'),'utf8'))],
  ['renderer e Firestore voltam com segurança após alternar ou restaurar a página', /if\(!productGrid&&!categoryFilter&&!featuredProducts\)return;/.test(app) && /if\(productGrid\)productGrid\.innerHTML/.test(app) && /window\.addEventListener\('pageshow',event=>\{if\(event\.persisted\)window\.location\.reload\(\);\}/.test(app)],
  ['painel permite apagar todos os contatos com backup, reautenticação e preservação dos limitadores', /id="deleteAllContacts"/.test(app) && /function openProtectedBulkDeleteDialog/.test(app) && /messageLimits/.test(app) && /EXCLUIR TODOS OS CONTATOS/.test(app)],
  ['redefinição de perfis remove VIP em lote, baixa cópia e preserva contas de autenticação', /id="resetCustomerProfiles"/.test(app) && /REDEFINIR PERFIS E VIPS/.test(app) && /EmailAuthProvider\.credential/.test(app) && /Firebase Authentication/.test(app) && /byUid=new Map/.test(app)],
  ['exclusão individual de cliente remove a associação VIP na mesma operação', /batch\.delete\(doc\(db,'customers',uid\)\);batch\.delete\(doc\(db,'vipUsers',uid\)\)/.test(app)],
  ['pedido entregue tem ação clara de finalizar e registrar pagamento/canal', /data-close-order/.test(app) && /FINALIZAR PEDIDO/.test(app) && /finalizeReservationSale\(/.test(app)],
  ['alertas em segundo plano informam quando falta configuração e autenticam a inscrição administrativa', /CONFIGURAR AVISOS EM SEGUNDO PLANO/.test(app) && /isAdminPushConfigured\(\)/.test(app) && /enableAdminPush\(user\)/.test(app) && /OneSignal\.User\.PushSubscription\.optIn/.test(fs.readFileSync(path.join(root,'admin-push.js'),'utf8')) && /notifyAdminPushForOrder/.test(app) && /snapshot\.docChanges\(\)/.test(app)],
  ['worker de avisos valida token Firebase, autorização administrativa e pedido dono antes de notificar', /verifyFirebaseToken/.test(fs.readFileSync(path.join(root,'cloudflare-push/src/index.js'),'utf8')) && /authorizeAdmin/.test(fs.readFileSync(path.join(root,'cloudflare-push/src/index.js'),'utf8')) && /orders\/new/.test(fs.readFileSync(path.join(root,'cloudflare-push/src/index.js'),'utf8')) && /include_subscription_ids/.test(fs.readFileSync(path.join(root,'cloudflare-push/src/index.js'),'utf8')) && /ONESIGNAL_REST_API_KEY/.test(fs.readFileSync(path.join(root,'cloudflare-push/src/index.js'),'utf8'))],
  ['botão WhatsApp prepara a mensagem para o número administrativo informado', /wa\.me\/556381258397/.test(app) && /adminReservationAlertLink/.test(app)],
  ['conta administrativa requer e-mail confirmado e autorização própria', /request\.auth\.token\.email_verified == true/.test(rules) && /exists\(\/databases\/\$\(database\)\/documents\/admins/.test(rules)],
  ['admin por documento continua autorizado quando o token não possui a reivindicação opcional admin', /'admin' in request\.auth\.token[\s\S]*?exists\(\/databases\/\$\(database\)\/documents\/admins/.test(rules)],
  ['custos do catálogo permanecem em coleção privada', /match \/productCosts\/[\s\S]*?allow get, list: if isAdmin\(\)/.test(rules)],
	  ['produtos de exemplo usam imagens e permanecem como rascunho até revisão', (seed.match(/id: 'seed-/g) || []).length === 8 && /active:false/.test(app)],
	  ['categorias da vitrine vêm somente de produtos ativos e peças sem estoque aparecem esgotadas', /categoriesList = \['Todas',[\s\S]*activeProducts\(\)\.map\(p => String\(p\.category/.test(app) && /sold-out-badge/.test(app) && /stockForSize\(product,item\.size\)/.test(app)],
  ['loja mantém título, slogan e formulário da marca', /Gente, Moda e Comunidade/.test(html) && /id="contactForm"/.test(html)],
  ['favicon e ícone de tela inicial usam a logo transparente da GRAÇA', /rel="icon" type="image\/png" href="assets\/graca-logo-transparent\.png"/.test(html) && /rel="apple-touch-icon" href="assets\/graca-logo-transparent\.png"/.test(html)],
  ['campanha visual da página inicial usa foto real da coleção e regras responsivas claras', /class="art-photo" src="assets\/graca-modelo-hero\.jpg"/.test(html) && /\.hero\.page-section\{[\s\S]*?background-image:none!important/.test(fs.readFileSync(path.join(root,'style.css'),'utf8')) && /@media\(max-width:680px\)[\s\S]*?\.hero\.page-section\{min-height:0;grid-template-columns:1fr/.test(fs.readFileSync(path.join(root,'style.css'),'utf8'))],
  ['quatro cartões da história usam artes locais correspondentes aos temas da marca', ['graca-story-gente-moda.jpg','graca-story-consciencia.jpg','graca-story-identidade.jpg','graca-story-historia.jpg','graca-modelo-comunidade.jpg'].every(asset => html.includes(`assets/${asset}`))],
  ['cartazes novos aparecem inteiros e a foto VIP enquadra o topo da modelo', html.includes('20261115-story2') && /\.brand-story-card img\{[^}]*object-fit:contain/.test(fs.readFileSync(path.join(root,'style.css'),'utf8')) && /\.community-visual img\{[^}]*object-position:center top/.test(fs.readFileSync(path.join(root,'style.css'),'utf8')) && /aspect-ratio:4\/5/.test(fs.readFileSync(path.join(root,'style.css'),'utf8'))],
  ['slogan editorial foi atualizado e não mantém a frase anterior', /Nosso coração é nostálgico, nossa estética tem muito dos anos 2000\. Moda atemporal\./.test(html) && !/Toda a estética da marca se resume nos anos 2000\./.test(html)],
  ['painel Clientes/VIP não oferece cadastro manual de membros VIP', !/newVipMember|manualVipEditor|\+ Cadastrar VIP/.test(app)],
  ['todas as abas administrativas compartilham o novo sistema visual', /\.admin-layout\{\s*grid-template-columns:minmax\(190px,230px\)/.test(fs.readFileSync(path.join(root,'style.css'),'utf8')) && /\.admin-content \.admin-table-wrap/.test(fs.readFileSync(path.join(root,'style.css'),'utf8'))],
  ['detalhe do produto mantém foto limitada à coluna e informações/variações selecionáveis', /detail-art \$\{htm\(p\.color\|\|'pink'\)\}\$\{photo\?' has-photo':''\}/.test(app) && /\.detail-art\.has-photo\{position:relative/.test(fs.readFileSync(path.join(root,'style.css'),'utf8')) && /#detailAdd\{width:100%/.test(fs.readFileSync(path.join(root,'style.css'),'utf8'))],
  ['comentários publicados são compartilhados pelo Firestore com limitador atômico por conta', /collection\(db,'comments'\)[\s\S]*?where\('status','==','published'\)[\s\S]*?onSnapshot/.test(app) && /batch\.set\(commentRef,\{uid:user\.uid/.test(app) && /commentLimits',user\.uid/.test(app)],
  ['painel possui aba para revisar e excluir comentários', /\['comments','COMENTÁRIOS'\]/.test(app) && /adminTab==='comments'\)return renderAdminComments/.test(app) && /data-delete-comment/.test(app)],
  ['regras aceitam comentários somente de conta confirmada e limitam exclusão ao admin', /match \/comments\/[\s\S]*?email_verified == true[\s\S]*?allow delete: if isAdmin\(\);/.test(rules) && /allow update: if false;/.test(rules)],
  ['teste local pode usar emuladores sem alterar o destino publicado', /\['localhost', '127\.0\.0\.1'\]\.includes\(location\.hostname\)/.test(fs.readFileSync(path.join(root,'firebase.js'),'utf8')) && /get\('emulator'\) === '1'/.test(fs.readFileSync(path.join(root,'firebase.js'),'utf8'))],
  ['regras usam negação padrão', /match \/\{document=\*\*\}[\s\S]*allow read, write: if false;/.test(rules)]
];

for (const [label, passed] of checks) passed ? ok(label) : fail(label);
if (failed.length) {
  for (const message of failed) process.stderr.write(`Falha: ${message}\n`);
  process.exit(1);
}
ok('arquivos públicos sincronizados');
process.stdout.write('Verificação estática local concluída. O processo não cria dados de teste no banco de produção.\n');

