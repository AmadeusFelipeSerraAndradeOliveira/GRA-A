import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  getIdToken,
  getIdTokenResult,
  onAuthStateChanged,
  signInAnonymously,
  sendEmailVerification,
  sendPasswordResetEmail,
  reload,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updateProfile
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js";
import {
  collection, deleteDoc, deleteField, doc, getDoc, getDocs, getFirestore, limit, onSnapshot, orderBy, query,
  runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch
} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";
import app from "./firebase.js";
import { exampleProductTemplates } from "./catalog-seed.js";
import { CLOUDINARY_CONFIG } from "./cloudinary-config.js";
import { adminPushActivationUrl, isAdminPushOrigin, enableAdminPush, isAdminPushConfigured, notifyAdminPushForOrder, prepareAdminPush } from "./admin-push.js?v=20261114-mobile-push-2";

/* GRAÇA GMC · vitrine, reservas e gestão operacional no Firebase. */
const auth = getAuth(app);
auth.languageCode = 'pt-BR';
const db = getFirestore(app);
const authReturnOrigin = 'https://graca-454ff.web.app';
function emailActionSettings(path='/?emailVerified=1') {
  return {url:new URL(path,authReturnOrigin).toString()};
}
async function sendBrandedVerificationEmail(user) {
  auth.languageCode='pt-BR';
  return sendEmailVerification(user,emailActionSettings());
}
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const money = n => n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const uid = () => 'G'+Math.random().toString(36).slice(2,9).toUpperCase();
const seedProducts = [
 {id:'p1',name:'Blusa Movimento',category:'Blusas',price:89.9,stock:12,sizes:['P','M','G'],color:'pink',mark:'GRAÇA',description:'Uma peça cheia de atitude para compor looks autênticos.',featured:true},
 {id:'p2',name:'Saia Energia',category:'Saias',price:119.9,stock:8,sizes:['P','M','G'],color:'green',mark:'ENERGIA',description:'Movimento, cor e personalidade em uma só peça.',featured:true},
 {id:'p3',name:'Vestido Presença',category:'Vestidos',price:159.9,stock:5,sizes:['P','M','G'],color:'yellow',mark:'PRESENÇA',description:'Silhueta marcante para você ocupar todos os espaços.',featured:true},
 {id:'p4',name:'Calça Essência',category:'Calças',price:139.9,stock:9,sizes:['36','38','40','42'],color:'red',mark:'ESSÊNCIA',description:'Versátil e atemporal, feita para muitas combinações.',featured:false},
 {id:'p5',name:'Top Frequência',category:'Blusas',price:69.9,stock:15,sizes:['P','M','G'],color:'green',mark:'FREQ.',description:'Um essencial nada básico para o seu guarda-roupa.',featured:false},
 {id:'p6',name:'Camisa Livre',category:'Camisas',price:129.9,stock:6,sizes:['P','M','G'],color:'pink',mark:'LIVRE',description:'Clássica com uma dose extra de personalidade.',featured:false}
];
const get = (k, fallback) => {try{return JSON.parse(localStorage.getItem('graca_'+k)) ?? fallback}catch{return fallback}};
const set = (k,v) => localStorage.setItem('graca_'+k,JSON.stringify(v));
let products=get('products',seedProducts), cart=get('cart',[]), orders=get('orders',[]), customers=get('customers',[]), messages=get('messages',[]), discounts=get('discounts',[]);
let currentUser=null, selectedSize='M', adminTab='overview', isAdmin=false, cloudinaryWorkerEndpoint='';
const toast = msg => {const el=$('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('show'),2600)};
function categories(){return ['Todas',...new Set(products.map(p=>p.category))]}
function openModal(html){$('#modalContent').innerHTML=html;$('#modalBackdrop').classList.add('open');document.body.style.overflow='hidden'}
function closeModal(){
  vipOfferUnsubscribers?.forEach(unsubscribe=>unsubscribe());
  vipOfferUnsubscribers=[];
  $('#modalBackdrop').classList.remove('open');document.body.style.overflow='';
}
function openProduct(id){
 const p=products.find(x=>x.id===id);if(!p)return;selectedSize=p.sizes[0]||'Único';
 openModal(`<div class="product-detail"><div class="detail-art ${p.color}">${p.mark}</div><div><div class="section-kicker">GRAÇA / FICHA DA PEÇA</div><h2 id="modalTitle">${p.name}</h2><strong>${money(p.price)}</strong><p>${p.description}</p><p class="fine-print">ESTOQUE: ${p.stock} UNIDADES</p><label class="fine-print">SELECIONE O TAMANHO</label><div class="size-options">${p.sizes.map(s=>`<button data-size="${s}" class="${s===selectedSize?'selected':''}">${s}</button>`).join('')}</div><button class="pill-button dark" id="detailAdd" ${p.stock<1?'disabled':''}>ADICIONAR AO CARRINHO ↗</button><p class="fine-print">Entrega grátis em Palmas · TO.</p></div></div>`);
 $$('[data-size]').forEach(b=>b.onclick=()=>{selectedSize=b.dataset.size;$$('[data-size]').forEach(x=>x.classList.toggle('selected',x===b))});
 $('#detailAdd').onclick=()=>{addToCart(p.id,selectedSize);closeModal();openCart()};
}
function addToCart(id,size){const p=products.find(x=>x.id===id);if(!p||p.stock<1)return toast('Produto indisponível.');const item=cart.find(x=>x.id===id&&x.size===size);if(item)item.qty=Math.min(item.qty+1,p.stock);else cart.push({id,size,qty:1});saveAll();renderCart();toast('Peça adicionada ao carrinho!')}
function openCart(){$('#cartDrawer').classList.add('open');$('#drawerScrim').classList.add('open');renderCart();if(cartCoupon&&appliedCartCoupon?.code!==cartCoupon)void applyCartCoupon(cartCoupon)}
function closeCart(){$('#cartDrawer').classList.remove('open');$('#drawerScrim').classList.remove('open')}
function trackOrder(id=''){openModal(`<div class="section-kicker">ACOMPANHAMENTO DE PEDIDOS</div><h2 id="modalTitle">ACOMPANHE SEU PEDIDO.</h2><form class="modal-form" id="trackForm"><label>CÓDIGO DO PEDIDO<input name="id" required value="${id}"></label><button class="pill-button dark">CONSULTAR ↗</button></form><div id="trackResult"></div>`);$('#trackForm').onsubmit=e=>{e.preventDefault();const code=new FormData(e.target).get('id').trim().toUpperCase(),o=orders.find(x=>x.id===code);$('#trackResult').innerHTML=o?`<div class="metric"><span>${o.id} · ${new Date(o.created).toLocaleString('pt-BR')}</span><strong>${o.status}</strong><p>${money(o.total)} · ${o.delivery}</p></div>`:'<div class="empty-state">NÃO ENCONTRAMOS ESSE PEDIDO.</div>'}}
function adminLogin(){openModal(`<div class="section-kicker">GRAÇA / PAINEL</div><h2 id="modalTitle">ÁREA ADMINISTRATIVA.</h2><p>Entre com uma conta autorizada. A autorização vem da coleção admins do Firebase ou da função administrativa segura da conta.</p><form class="modal-form" id="adminLogin"><label>E-MAIL<input name="email" type="email" autocomplete="username" required></label><label>SENHA<input name="password" type="password" autocomplete="current-password" required></label><button class="pill-button dark">ENTRAR NO PAINEL ↗</button></form><p class="fine-print">A conta precisa estar confirmada e autorizada em admins/{UID}.</p>`);$('#adminLogin').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{const credential=await signInWithEmailAndPassword(auth,String(f.get('email')).trim(),String(f.get('password')));if(!credential.user.emailVerified){isAdmin=false;toast('Confirme o e-mail desta conta antes de acessar o painel.');return}isAdmin=await hasAdminAccess(credential.user);if(!isAdmin){toast('Acesso negado. Confira se o UID desta conta existe em admins no Firestore.');return}currentUser=profileFor(credential.user);memberNav();closeModal();renderAdmin()}catch(error){toast(authError(error))}}}
async function hasAdminAccess(user){
 if(!user?.emailVerified)return false;
 try{
  const token=await getIdTokenResult(user,true);
  if(token.claims.admin===true)return true;
  const adminDoc=await getDoc(doc(db,'admins',user.uid));
  return adminDoc.exists();
 }catch(error){console.error('Não foi possível verificar a autorização administrativa:',error);return false}
}
async function openAdmin(){
 const user=auth.currentUser;
 if(user?.emailVerified&&await hasAdminAccess(user)){
  currentUser=profileFor(user);isAdmin=true;memberNav();renderAdmin();return;
 }
 isAdmin=false;adminLogin();
}
function renderAdmin(){if(!isAdmin){adminLogin();return}closeCart();$('#app').innerHTML=`<section class="admin-shell"><div class="admin-top"><b>GRAÇA® / ADMIN STUDIO</b><div><span class="fine-print">ACESSO AUTORIZADO</span> <button class="mini-button" id="adminExit">VOLTAR AO SITE</button></div></div><div class="admin-layout"><aside class="admin-side">${[['overview','VISÃO GERAL'],['products','PRODUTOS'],['orders','PEDIDOS'],['customers','CLIENTES / VIP'],['messages','MENSAGENS'],['comments','COMENTÁRIOS'],['discounts','CUPONS'],['analytics','ANÁLISES']].map(([k,v])=>`<button data-tab="${k}" class="${adminTab===k?'active':''}">${v}</button>`).join('')}</aside><div class="admin-content" id="adminContent"></div></div></section>`;
 $('#adminExit').onclick=()=>location.reload();$$('[data-tab]').forEach(b=>b.onclick=()=>{adminTab=b.dataset.tab;renderAdmin()});renderAdminContent()}
function renderAdminContentOriginal(){}
function table(headers,rows){return `<div style="overflow:auto"><table class="admin-table"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}
let searchLogTimer;$('#searchInput').addEventListener('input',()=>{renderProducts();clearTimeout(searchLogTimer);searchLogTimer=setTimeout(()=>{const term=$('#searchInput').value.trim().toLowerCase();if(term.length<2)return;searchEvents.push({term,at:new Date().toISOString()});searchEvents=searchEvents.slice(-1000);saveAll()},600)});$('#categoryFilter').addEventListener('change',renderProducts);$('#sortFilter').addEventListener('change',renderProducts);
$('#cartBtn').onclick=openCart;$('#cartClose').onclick=closeCart;$('#drawerScrim').onclick=closeCart;$('#modalClose').onclick=closeModal;$('#modalBackdrop').addEventListener('click',e=>{if(e.target.id==='modalBackdrop')closeModal()});
$('#adminLink').onclick=openAdmin;$('#menuToggle').onclick=()=>$('#mainNav').classList.toggle('open');$$('#mainNav a').forEach(a=>a.onclick=()=>$('#mainNav').classList.remove('open'));
$('#contactForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);messages.unshift({name:f.get('name'),email:f.get('email'),subject:f.get('subject'),message:f.get('message'),created:new Date().toISOString()});saveAll();e.target.reset();toast('Mensagem registrada nesta demonstração!')};
// Initial rendering runs after the local feature layer below is initialized.
// Subtle pointer-based 3D depth, disabled for touch and reduced-motion users.
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches, fine=matchMedia('(pointer:fine)').matches;
if(!reduce&&fine){document.addEventListener('pointermove',e=>{const art=$('#heroArt .art-frame');if(art){const r=art.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;art.style.transform=`rotateY(${x*10+4}deg) rotateX(${-y*8}deg) rotateZ(4deg)`}});document.addEventListener('pointerover',e=>{const card=e.target.closest('.product-visual');if(card)card.dataset.hover='1'});document.addEventListener('pointermove',e=>{const card=e.target.closest('.product-visual');if(!card)return;const r=card.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;card.style.transform=`perspective(700px) rotateY(${x*9}deg) rotateX(${-y*7}deg) translateY(-3px)`});document.addEventListener('pointerout',e=>{const card=e.target.closest('.product-visual');if(card)card.style.transform=''})}
window.addEventListener('hashchange',()=>{if(location.hash==='#admin')openAdmin()});

// Prévia local das funcionalidades GRAÇA. Não usar para dados pessoais ou cobrança real.
let comments=get('comments',[]), cartCoupon=get('cartCoupon',''), pendingMemberAction='', orderStatusTab='Todos', searchEvents=get('searchEvents',[]);
const htm=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const unitPrice=p=>Math.round(Number(p.price||0)*(100-Math.max(0,Math.min(99,Number(p.discount||0)))))/100;
const normalizeCouponCode=value=>String(value||'').trim().toUpperCase().replace(/\s+/g,'');
const couponOk=code=>discounts.find(d=>d.code===normalizeCouponCode(code)&&d.active&&(d.maxUses==null||Number(d.uses||0)<Number(d.maxUses)));
function saveAll(){set('products',products);set('cart',cart);set('orders',orders);set('customers',customers);set('messages',messages);set('discounts',discounts);set('comments',comments);set('cartCoupon',cartCoupon);set('searchEvents',searchEvents)}
function renderProducts(){
 const term=$('#searchInput').value.toLowerCase(),cat=$('#categoryFilter').value||'Todas',sort=$('#sortFilter').value;
 let list=products.filter(p=>(cat==='Todas'||p.category===cat)&&(p.name+' '+p.description+' '+p.category).toLowerCase().includes(term));
 if(sort==='price-asc')list.sort((a,b)=>unitPrice(a)-unitPrice(b));if(sort==='price-desc')list.sort((a,b)=>unitPrice(b)-unitPrice(a));if(sort==='name')list.sort((a,b)=>a.name.localeCompare(b.name));if(sort==='featured')list.sort((a,b)=>Number(b.featured)-Number(a.featured));
 const card=(p,i)=>'<article class="product-card" data-product="'+htm(p.id)+'"><div class="product-visual '+htm(p.color)+(p.imageUrl?' has-photo':'')+'" data-mark="'+htm(p.mark)+'">'+(p.imageUrl?'<img class="product-photo" src="'+htm(p.imageUrl)+'" alt="'+htm(p.name)+'">':'')+'<span class="product-index">GMC / '+String(i+1).padStart(2,'0')+'</span><button class="quick-add" data-add="'+htm(p.id)+'">+</button></div><div class="product-info"><div><h4>'+htm(p.name)+'</h4><p>'+htm(p.category.toUpperCase())+'</p></div><span class="product-price">'+(p.discount?'<del>'+money(p.price)+'</del> <b>'+money(unitPrice(p))+'</b>':'<b>'+money(p.price)+'</b>')+'</span></div></article>';
 $('#productGrid').innerHTML=list.length?list.map(card).join(''):'<div class="empty-state">NENHUMA PEÇA ENCONTRADA.</div>';
 $('#categoryFilter').innerHTML=categories().map(c=>'<option value="'+htm(c)+'" '+(c===cat?'selected':'')+'>'+htm(c==='Todas'?'Todas as categorias':c)+'</option>').join('');
 const picks=products.filter(p=>p.featured),box=$('#featuredProducts');box.innerHTML=picks.length?picks.map(card).join(''):'<div class="empty-state">A curadoria será exibida aqui.</div>';
 $$('[data-product]').forEach(el=>el.onclick=e=>{if(!e.target.closest('[data-add]'))openProduct(el.dataset.product)});$$('[data-add]').forEach(b=>b.onclick=e=>{e.stopPropagation();openProduct(b.dataset.add)});
}
function cartTotalsLegacy(){const sub=cart.reduce((s,i)=>s+unitPrice(products.find(p=>String(p.id)===String(i.id))||{price:0})*i.qty,0),coupon=couponOk(cartCoupon),off=coupon?sub*coupon.value/100:0;return{sub,coupon,off,total:Math.max(0,sub-off)}}
function renderCart(){
 $('#cartCount').textContent=cart.reduce((s,i)=>s+i.qty,0);
 $('#cartItems').innerHTML=cart.length?cart.map((i,n)=>{const p=products.find(x=>String(x.id)===String(i.id));return p?'<div class="cart-line"><div class="cart-thumb">'+htm(p.mark)+'</div><div><h4>'+htm(p.name)+'</h4><small>'+htm(i.size)+' · '+money(unitPrice(p))+'</small><div class="qty-controls"><button data-q="'+n+'" data-delta="-1">−</button>'+i.qty+'<button data-q="'+n+'" data-delta="1">+</button></div></div><button data-rm="'+n+'">×</button></div>':''}).join(''):'<div class="empty-state">SEU CARRINHO ESTÁ VAZIO.</div>';
 const t=cartTotals();$('#cartSummary').innerHTML=cart.length?'<form id="couponForm" class="coupon-form"><label>CUPOM DE DESCONTO</label><div><input name="coupon" value="'+htm(cartCoupon)+'" placeholder="Ex.: GRACA10"><button class="mini-button">APLICAR</button></div>'+(cartCoupon?'<small>'+(t.coupon?'Cupom aplicado.':'Cupom inválido ou esgotado.')+'</small>':'')+'</form><div class="total"><span>SUBTOTAL</span><strong>'+money(t.sub)+'</strong></div>'+(t.coupon?'<div class="total"><span>DESCONTO</span><strong>−'+money(t.off)+'</strong></div>':'')+'<div class="total"><span>TOTAL</span><strong>'+money(t.total)+'</strong></div><button id="checkoutBtn" class="pill-button dark">IR PARA FINALIZAÇÃO ↗</button>':'';
 $$('[data-q]').forEach(b=>b.onclick=()=>{const n=+b.dataset.q;cart[n].qty+=+b.dataset.delta;if(cart[n].qty<1)cart.splice(n,1);saveAll();renderCart()});$$('[data-rm]').forEach(b=>b.onclick=()=>{cart.splice(+b.dataset.rm,1);saveAll();renderCart()});
 $('#couponForm')?.addEventListener('submit',e=>{e.preventDefault();cartCoupon=new FormData(e.target).get('coupon').trim().toUpperCase();saveAll();renderCart();toast(couponOk(cartCoupon)?'Cupom aplicado.':'Cupom não disponível.')});$('#checkoutBtn')?.addEventListener('click',checkout);
}
function authError(error){const messages={
 'auth/invalid-credential':'E-mail ou senha incorretos.',
 'auth/invalid-email':'Confira o formato do e-mail.',
 'auth/email-already-in-use':'Não foi possível criar a conta. Confira os dados, tente entrar ou recupere a senha.',
 'auth/weak-password':'A senha precisa ter pelo menos 8 caracteres.',
 'auth/user-not-found':'E-mail ou senha incorretos. Confira os dados ou crie uma conta.',
 'auth/too-many-requests':'Muitas tentativas. Aguarde um pouco e tente novamente.',
 'auth/operation-not-allowed':'O login por e-mail e senha ainda precisa ser ativado no Firebase Authentication.',
 'auth/unauthorized-domain':'Este endereço do site precisa ser autorizado no Firebase Authentication.'
};return messages[error?.code]||'Não foi possível concluir. Confira a conexão e tente novamente.'}
function profileFor(user){
 if(!user)return null;
 const saved=customers.find(c=>c.uid===user.uid)||customers.find(c=>c.email===user.email)||{};
 return {...saved,id:user.uid,uid:user.uid,name:user.displayName||saved.name||(user.email?user.email.split('@')[0]:'Visitante'),email:user.email||'',phone:saved.phone||'',vip:Boolean(user.emailVerified&&saved.vip),emailVerified:user.emailVerified,address:saved.address||{},created:saved.created||new Date().toISOString()};
}
function saveCustomerProfile(profile){
 const index=customers.findIndex(c=>c.uid===profile.uid||c.email===profile.email);
 if(index<0)customers.push(profile);else customers[index]={...customers[index],...profile};
 saveAll();
}
function accountModal(mode='login',notice=''){
 const signup=mode==='signup';
 openModal('<div class="section-kicker">MY GRAÇA</div><h2 id="modalTitle">'+(signup?'CADASTRO OPCIONAL':'ENTRE NA SUA CONTA')+'</h2>'+(signup?'<p>Você pode reservar sem criar conta. A Comunidade VIP oferece acesso a cupons, descontos, campanhas e novidades quando a GRAÇA os publicar.</p><p>Use uma senha com pelo menos 12 caracteres. Vamos enviar um link para confirmar seu e-mail.</p><form class="modal-form" id="signupForm"><label>NOME<input name="name" autocomplete="name" required></label><label>E-MAIL<input name="email" type="email" autocomplete="email" required></label><label>WHATSAPP<input name="phone" autocomplete="tel" required></label><label>SENHA<input name="password" type="password" autocomplete="new-password" minlength="12" required></label><label class="consent-row"><input name="marketingConsent" type="checkbox"> Aceito receber novidades e ofertas por e-mail ou WhatsApp. Opcional; posso mudar de ideia depois.</label><button class="pill-button dark">CRIAR CONTA VIP ↗</button></form><button id="toLogin" class="text-button">JÁ TENHO UMA CONTA</button>':'<p>'+htm(notice||'Informe seu e-mail e sua senha cadastrados.')+'</p><form class="modal-form" id="loginForm"><label>E-MAIL<input name="email" type="email" autocomplete="username" required></label><label>SENHA<input name="password" type="password" autocomplete="current-password" required></label><button class="pill-button dark">ENTRAR ↗</button></form><button id="resetPassword" class="text-button">ESQUECI MINHA SENHA</button><p class="fine-print">A senha é validada pelo Firebase Authentication.</p><button id="toSignup" class="text-button">CRIAR CONTA VIP — OPCIONAL</button>'));
 if(signup){
   $('#signupForm').onsubmit=async e=>{
    e.preventDefault();const f=new FormData(e.target),email=String(f.get('email')).trim().toLowerCase(),name=String(f.get('name')).trim();
    try{
     const credential=await createUserWithEmailAndPassword(auth,email,String(f.get('password')));
     await updateProfile(credential.user,{displayName:name});
     await sendBrandedVerificationEmail(credential.user);
     const profile={id:credential.user.uid,uid:credential.user.uid,name,email,phone:String(f.get('phone')).trim(),marketingConsent:f.get('marketingConsent')==='on',vip:false,emailVerified:false,created:new Date().toISOString(),address:{}};
     await saveCustomerProfile(profile);currentUser=null;memberNav();registrationWelcome();
    }catch(error){toast(authError(error))}
   };
  $('#toLogin').onclick=()=>accountModal('login');
 }else{
   $('#loginForm').onsubmit=async e=>{
    e.preventDefault();const f=new FormData(e.target),email=String(f.get('email')).trim().toLowerCase();
    try{
     const credential=await signInWithEmailAndPassword(auth,email,String(f.get('password')));
     await reload(credential.user);
     if(!credential.user.emailVerified){await sendBrandedVerificationEmail(credential.user);await signOut(auth);currentUser=null;memberNav();return registrationWelcome(true)}
     await credential.user.getIdToken(true);
     currentUser=profileFor(credential.user);saveCustomerProfile(currentUser);memberNav();
     const action=pendingMemberAction;pendingMemberAction='';closeModal();
     if(action==='checkout'){openCart();checkout()}
     else if(action==='comment')toast('Agora você pode comentar em GRAÇA É ENCONTRO.');
     else clientMenu();
    }catch(error){toast(authError(error))}
   };
  $('#resetPassword').onclick=async()=>{const email=$('#loginForm [name="email"]').value.trim();if(!email)return toast('Informe seu e-mail para receber o link de recuperação.');try{auth.languageCode='pt-BR';await sendPasswordResetEmail(auth,email,emailActionSettings('/'));toast('Enviamos um link seguro para redefinir sua senha.')}catch(error){toast(authError(error))}};
  $('#toSignup').onclick=()=>accountModal('signup');
 }
}
function registrationWelcome(resent=false){openModal('<div class="section-kicker">CONFIRME SEU E-MAIL</div><h2 id="modalTitle">QUASE LÁ.</h2><p>'+(resent?'Sua conta ainda não foi confirmada. Enviamos um novo link de verificação.':'Enviamos um link seguro para confirmar que este endereço de e-mail pertence a você.')+'</p><p>A confirmação libera a Comunidade VIP. Abra o e-mail enviado para você e use o botão de confirmação. A GRAÇA nunca pedirá sua senha ou um código de acesso por e-mail.</p><p class="fine-print">Depois de confirmar, volte ao site e entre novamente para ver o acesso liberado no painel da sua conta. Se não encontrar a mensagem, confira também a pasta Spam.</p><button class="pill-button dark" id="backToLogin">VOLTAR AO LOGIN</button>');$('#backToLogin').onclick=()=>accountModal('login')}
function memberNav(){const b=$('#accountBtn'),menu=$('#clientMenuBtn');if(!b||!menu)return;b.textContent=currentUser&&currentUser.emailVerified?'OI, '+currentUser.name.split(' ')[0].toUpperCase():'ENTRAR';menu.hidden=!(currentUser&&currentUser.emailVerified)}
function clientMenu(){
 if(!currentUser)return accountModal('login');
 openModal('<div class="section-kicker">MY GRAÇA</div><h2 id="modalTitle">MINHA CONTA</h2><div class="client-menu-list"><button data-member="vip">COMUNIDADE VIP</button><button data-member="orders">STATUS DO PEDIDO</button><button data-member="profile">PERFIL</button><button data-member="support">MENSAGENS DE SUPORTE</button><button data-member="logout">SAIR</button></div>');
 $$('[data-member]').forEach(b=>b.onclick=async()=>{const k=b.dataset.member;if(k==='vip')vipPage();if(k==='orders')orderHistory();if(k==='profile')profileEditor();if(k==='support')supportPanel();if(k==='logout'){await signOut(auth);currentUser=null;isAdmin=false;memberNav();closeModal()}});
}
function customerArea(){clientMenu()}
function vipForm(){currentUser?vipPage():accountModal('signup')}
function vipPage(){}
function orderHistory(){const mine=orders.filter(o=>currentUser&&o.email===currentUser.email);openModal('<div class="section-kicker">PEDIDOS</div><h2 id="modalTitle">STATUS DO PEDIDO</h2>'+(mine.length?mine.map(o=>'<article class="order-card"><strong>'+htm(o.id)+' · '+htm(o.status)+'</strong><span>'+money(o.total)+'</span></article>').join(''):'<div class="empty-state">SEUS PEDIDOS APARECERÃO AQUI.</div>'))}
function profileEditor(){if(!currentUser)return accountModal('login');const a=currentUser.address||{};openModal('<h2 id="modalTitle">PERFIL</h2><form id="profileForm" class="modal-form"><label>NOME<input name="name" value="'+htm(currentUser.name)+'" required></label><label>WHATSAPP<input name="phone" value="'+htm(currentUser.phone)+'"></label><label>CEP<input name="zip" value="'+htm(a.zip)+'"></label><label>RUA / NÚMERO<input name="street" value="'+htm(a.street)+'"></label><label>COMPLEMENTO<input name="complement" value="'+htm(a.complement)+'"></label><label>BAIRRO<input name="district" value="'+htm(a.district)+'"></label><label>CIDADE<input name="city" value="'+htm(a.city)+'"></label><label>ESTADO<input name="state" value="'+htm(a.state)+'"></label><button class="pill-button dark">SALVAR PERFIL</button></form>');$('#profileForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);currentUser.name=f.get('name');currentUser.phone=f.get('phone');currentUser.address={zip:f.get('zip'),street:f.get('street'),complement:f.get('complement'),district:f.get('district'),city:f.get('city'),state:f.get('state')};try{await updateProfile(auth.currentUser,{displayName:currentUser.name});saveCustomerProfile(currentUser);memberNav();clientMenu()}catch(error){toast(authError(error))}}}
function supportPanel(){if(!currentUser)return accountModal('login');const mine=messages.filter(m=>m.email===currentUser.email);openModal('<h2 id="modalTitle">MENSAGENS DE SUPORTE</h2>'+(mine.length?mine.map(m=>'<article class="support-message"><b>'+htm(m.subject)+'</b><p>'+htm(m.message)+'</p><p><strong>RESPOSTA:</strong> '+htm(m.reply||'Aguardando resposta')+'</p></article>').join(''):'<p>Ainda não há mensagens.</p>')+'<form id="supportForm" class="modal-form"><label>ASSUNTO<input name="subject" required></label><label>MENSAGEM<textarea name="message" required></textarea></label><button class="pill-button dark">ENVIAR</button></form>');$('#supportForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);messages.unshift({id:uid(),name:currentUser.name,email:currentUser.email,subject:f.get('subject'),message:f.get('message'),created:new Date().toISOString(),reply:''});saveAll();supportPanel()}}
function renderComments(){const box=$('#customerComments');if(box)box.innerHTML=comments.length?comments.map(c=>'<blockquote>'+htm(c.text)+'<cite>'+htm(c.name)+' · '+new Date(c.created).toLocaleDateString('pt-BR')+'</cite></blockquote>').join(''):'<p class="empty-state">SEJA A PRIMEIRA PESSOA A COMENTAR.</p>'}
$('#commentForm').onsubmit=e=>{e.preventDefault();if(!currentUser){pendingMemberAction='comment';return accountModal('login','Entre para publicar.')}const text=new FormData(e.target).get('comment').trim();if(text.length<8||text.length>500)return toast('Comentário deve ter entre 8 e 500 caracteres.');if(comments.some(c=>c.uid===currentUser.id&&c.text===text))return toast('Comentário repetido.');comments.unshift({uid:currentUser.id,name:currentUser.name,text,created:new Date().toISOString()});saveAll();renderComments();e.target.reset();toast('Comentário publicado.')}
$('#contactForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);messages.unshift({id:uid(),name:f.get('name'),email:f.get('email'),subject:f.get('subject'),message:f.get('message'),created:new Date().toISOString(),reply:''});saveAll();e.target.reset();toast('Mensagem registrada nesta prévia.')}
function renderAdminContent(){}
function productEditor(id=''){
 throw new Error('O editor seguro de produtos ainda está sendo inicializado.');
 const p=products.find(x=>String(x.id)===String(id))||{name:'',category:'Blusas',price:'',cost:'',discount:0,stock:0,sizes:['P','M','G'],color:'pink',mark:'GRAÇA',description:'',featured:false,imageUrl:''};let image=p.imageUrl||'';
 const gallery=[...new Set(['assets/graca-editorial-background.jfif',...products.map(x=>x.imageUrl).filter(Boolean)])];
 openModal('<h2 id="modalTitle">'+(id?'EDITAR PEÇA':'NOVA PEÇA')+'</h2><form id="productForm" class="modal-form"><label>NOME<input name="name" required value="'+htm(p.name)+'"></label><label>CATEGORIA<input name="category" required value="'+htm(p.category)+'"></label><label>PREÇO DE VENDA<input name="price" type="number" min="0" step=".01" required value="'+htm(p.price)+'"></label><label>CUSTO DE AQUISIÇÃO (PARA MARGEM)<input name="cost" type="number" min="0" step=".01" value="'+htm(p.cost??'')+'"></label><label>DESCONTO INDIVIDUAL (%)<input name="discount" type="number" min="0" max="99" value="'+htm(p.discount||0)+'"></label><label>ESTOQUE<input name="stock" type="number" min="0" value="'+htm(p.stock)+'"></label><label>TAMANHOS<input name="sizes" value="'+htm((p.sizes||[]).join(','))+'"></label><label>GALERIA DE MÍDIA<select id="productGallery"><option value="">Sem foto</option>'+gallery.map((x,i)=>'<option value="'+i+'">Mídia '+(i+1)+'</option>').join('')+'</select></label><label>OU ENVIAR FOTO DO COMPUTADOR<input id="photoFile" type="file" accept="image/*"></label><label>DESCRIÇÃO<textarea name="description">'+htm(p.description)+'</textarea></label><label><input type="checkbox" name="featured" '+(p.featured?'checked':'')+'> Vincular a “O seu próximo look favorito”</label><button class="pill-button dark">SALVAR</button></form>');
 $('#productGallery').onchange=e=>image=e.target.value===''?'':gallery[+e.target.value];
 $('#photoFile').onchange=e=>{const f=e.target.files[0];if(!f)return;if(f.size>600000)return toast('Imagem limitada a 600 KB na prévia.');const reader=new FileReader();reader.onload=()=>image=reader.result;reader.readAsDataURL(f)};
 $('#productForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),item={...p,id:id||uid(),name:f.get('name'),category:f.get('category'),price:+f.get('price'),cost:f.get('cost')===''?null:+f.get('cost'),discount:+f.get('discount'),stock:+f.get('stock'),sizes:f.get('sizes').split(',').map(x=>x.trim()),description:f.get('description'),featured:f.get('featured')==='on',imageUrl:image};if(id)products=products.map(x=>String(x.id)===String(id)?item:x);else products.push(item);saveAll();closeModal();renderAdminContent();renderProducts()};
}
$('#accountBtn').onclick=()=>currentUser?clientMenu():accountModal('login');$('#clientMenuBtn').onclick=clientMenu;$('#vipJoinBtn').onclick=vipForm;
renderComments();
// Fluxo de reserva e painel compartilhado no Firestore. O checkout antigo de
// pagamento é deliberadamente substituído nesta fase.
const migrationCandidates = get('products', []);
const reservationStatuses = ['Aguardando confirmação','Reserva confirmada','Em preparação','Disponível para retirada','Em rota de entrega','Entregue','Cancelado'];
const salesChannels = ['Loja física','Instagram','WhatsApp','Site','Outro'];
const paymentMethods = ['Pix','Cartão de crédito à vista','Cartão de crédito parcelado','Cartão de débito','Dinheiro','Transferência'];
const currentDay = new Date();
const firstDayOfMonth = new Date(currentDay.getFullYear(), currentDay.getMonth(), 1);
let analyticsFrom = firstDayOfMonth.toLocaleDateString('sv-SE');
let analyticsTo = currentDay.toLocaleDateString('sv-SE');
let categoriesFromFirestore = [];
let catalogLoaded = false;
let productUnsubscribe = null, productCostUnsubscribe = null, categoryUnsubscribe = null, orderUnsubscribe = null, customerUnsubscribe = null, messageUnsubscribe = null, vipUnsubscribe = null, financeSettingsUnsubscribe = null, commentsUnsubscribe = null, benefitUnsubscribers = [];
let firestoreComments = [];
let productCosts = new Map();
let migratingLegacyProductCosts = false;
let adminProductSearch = '';
let adminVipSearch = '';
let financeBaselineAt = null;
let pendingSiteReset = null;
let pendingProtectedBulkDelete = null;
let vipUsers = [];
let vipInviteUrl = '';
let appliedCartCoupon = null;
let vipOfferUnsubscribers = [];
let adminCouponCache = [];
let adminCampaignCache = [];
let savingReservation = false;
let importingExamples = false;
let orderSnapshotPrimed = false;
products = [];
orders = [];
customers = [];
discounts = [];

const safeDate = value => value?.toDate ? value.toDate() : new Date(value || Date.now());
const productCents = p => Math.round(Number(p.price || 0) * (100 - Math.max(0, Math.min(99, Number(p.discount || 0)))));
const displayTotal = order => order?.status==='Concluído'&&Number.isFinite(Number(order.saleTotalCents))?Number(order.saleTotalCents)/100:Number.isFinite(Number(order.totalCents))?Number(order.totalCents)/100:Number(order.total||0);
const isCloudinaryUrl = value => {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'res.cloudinary.com'
      && url.pathname.startsWith(`/${CLOUDINARY_CONFIG.cloudName}/image/upload/`);
  } catch { return false; }
};
function normalizeCloudinaryWorkerEndpoint(value) {
  let url;
  try { url = new URL(String(value || '').trim()); }
  catch { throw new Error('Cole a URL HTTPS do Worker de upload da GRAÇA.'); }
  const host = url.hostname.toLowerCase();
  const prefix = `${CLOUDINARY_CONFIG.uploadWorkerName.toLowerCase()}.`;
  const accountHost = host.startsWith(prefix) ? host.slice(prefix.length, -'.workers.dev'.length) : '';
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash
      || !host.endsWith('.workers.dev') || !/^[a-z0-9-]+$/.test(accountHost)
      || !['', '/upload'].includes(url.pathname)) {
    throw new Error(`Use a URL HTTPS do Worker ${CLOUDINARY_CONFIG.uploadWorkerName} em workers.dev, sem parâmetros extras.`);
  }
  return `${url.origin}/upload`;
}
async function getCloudinaryWorkerEndpoint() {
  if (cloudinaryWorkerEndpoint) return cloudinaryWorkerEndpoint;
  const saved = await getDoc(doc(db, 'settings', 'cloudinaryUpload')).catch(() => null);
  const endpoint = saved?.exists() ? saved.data().endpoint : CLOUDINARY_CONFIG.uploadWorkerEndpoint;
  if (!endpoint) throw new Error('Configure primeiro a URL do Worker Cloudinary no painel de Produtos.');
  cloudinaryWorkerEndpoint = normalizeCloudinaryWorkerEndpoint(endpoint);
  return cloudinaryWorkerEndpoint;
}
const isCloudinaryPublicId = value => typeof value === 'string'
  && value.length <= 255 && /^[A-Za-z0-9_-][A-Za-z0-9_/-]*$/.test(value) && !value.includes('//');
const galleryForProduct = product => {
  const listed = Array.isArray(product?.imageGallery) ? product.imageGallery : [];
  const source = listed.length ? listed : [{imageUrl:product?.imageUrl,imagePublicId:product?.imagePublicId}];
  return source.filter(image=>isCloudinaryUrl(image?.imageUrl)&&isCloudinaryPublicId(image?.imagePublicId)).slice(0,5);
};
const cloudinaryDeliveryUrl = (value,width=900) => {
  if (!isCloudinaryUrl(value)) return '';
  const marker='/image/upload/',index=value.indexOf(marker);
  if(index<0)return '';
  const tail=value.slice(index+marker.length),firstSegment=tail.split('/')[0];
  // Keep URLs that already have a Cloudinary transformation intact. A version
  // segment is not a transformation, so the delivery options go before it.
  if(/(?:^|,)(?:f|q|c|w|h|ar|dpr|g|e|r|b|a|l|bo|o|t)_/.test(firstSegment))return value;
  const safeWidth=Math.max(100,Math.min(1600,Math.round(Number(width)||900)));
  return `${value.slice(0,index+marker.length)}f_auto,q_auto,c_limit,w_${safeWidth}/${tail}`;
};
const normalizeOrder = (id,data) => ({
  ...data, id, customerName:data.customerName||data.name||'—', phone:data.phone||'',
  totalCents:Number.isFinite(Number(data.totalCents))?Number(data.totalCents):Math.round(Number(data.total||0)*100),
  createdAt:data.createdAt||data.created||new Date()
});
const activeProducts = () => products.filter(p => p.active !== false);
function stockForSize(product,size) {
  const stockBySize=product?.stockBySize;
  if(stockBySize&&typeof stockBySize==='object'&&!Array.isArray(stockBySize))return Math.max(0,Math.floor(Number(stockBySize[size])||0));
  const sizes=Array.isArray(product?.sizes)&&product.sizes.length?product.sizes:['Único'];
  // Older records only have one total. Keep that stock on the first variation
  // until an administrator assigns the actual quantities in the product form.
  return String(size)===String(sizes[0])?Math.max(0,Math.floor(Number(product?.stock)||0)):0;
}
function totalProductStock(product) {
  const stockBySize=product?.stockBySize;
  if(stockBySize&&typeof stockBySize==='object'&&!Array.isArray(stockBySize))return Object.values(stockBySize).reduce((sum,value)=>sum+Math.max(0,Math.floor(Number(value)||0)),0);
  return Math.max(0,Math.floor(Number(product?.stock)||0));
}
const friendlyFirestoreError = error => {
  if (error?.code === 'permission-denied') return 'O Firebase bloqueou a operação. Confira as regras publicadas e a autorização da conta.';
  if (error?.code === 'unavailable' || !navigator.onLine) return 'Sem conexão com o Firebase. Tente novamente quando a internet voltar.';
  if (error?.code === 'auth/operation-not-allowed') return 'Ative o provedor Anônimo em Firebase Authentication → Sign-in method.';
  return error?.message || 'Não foi possível salvar. Tente novamente.';
};
const friendlyReservationError = error => error?.code==='permission-denied'
  ? 'O Firebase recusou a reserva. Aguarde 30 segundos se este WhatsApp enviou outra solicitação recentemente; caso contrário, atualize a página e tente novamente. Se continuar, confira se o produto e o cupom seguem disponíveis.'
  : friendlyFirestoreError(error);

const submissionCooldownMs = 30_000;
const submissionDeviceStorageKey='graca_submission_device_id';
function getSubmissionDeviceId() {
  try {
    const existing=localStorage.getItem(submissionDeviceStorageKey);
    if(/^[a-f0-9-]{36}$/.test(existing||''))return existing;
  } catch(error) { console.warn('O identificador local de proteção não pôde ser lido.',error); }
  const created=crypto.randomUUID();
  try { localStorage.setItem(submissionDeviceStorageKey,created); }
  catch(error) { console.warn('O identificador local de proteção não pôde ser persistido.',error); }
  return created;
}
function checkBrowserCooldown(kind) {
  const key=`graca_${kind}_last_submit`,last=Number(localStorage.getItem(key)||0),remaining=submissionCooldownMs-(Date.now()-last);
  if(remaining>0)throw new Error(`Aguarde ${Math.ceil(remaining/1000)} segundos antes de enviar outra solicitação.`);
}
function markBrowserCooldown(kind) { localStorage.setItem(`graca_${kind}_last_submit`,String(Date.now())); }
function normalizeBrazilPhone(value) { return String(value||'').replace(/\D/g,''); }
function couponUsageLabel(coupon) {
  const total=Number(coupon.uses||0),reserved=Number(coupon.reservedUses||0),max=coupon.maxUses==null?null:Number(coupon.maxUses);
  return `${total} finalizado(s)${reserved?` · ${reserved} reservado(s)`:''}${max===null?' · sem limite':` / ${max}`}`;
}
function newConfirmationCode() {
  const bytes=new Uint8Array(8);crypto.getRandomValues(bytes);
  return `G${[...bytes].map(value=>value.toString(16).padStart(2,'0')).join('').toUpperCase()}`;
}
async function ensureSubmissionUser() {
  let user=auth.currentUser;
  if(user){
    try{
      await getIdToken(user,true);
      return user;
    }catch(error){
      const expiredSessionErrors=new Set(['auth/invalid-user-token','auth/user-token-expired','auth/invalid-refresh-token','auth/user-not-found','auth/user-disabled']);
      if(!expiredSessionErrors.has(error?.code))throw error;
      console.warn('Sessão Firebase expirada; iniciando uma sessão temporária nova para a reserva.',error?.code);
      await signOut(auth).catch(()=>{});
      currentUser=null;isAdmin=false;memberNav();
    }
  }
  return (await signInAnonymously(auth)).user;
}
async function createReservationRequest({orderId,uid:ownerUid,customerName,phone,items,totalCents,subtotalCents,discountCents,couponCode,couponPercent,deliveryMethod,address,pickupDetails,notes,marketingConsent}) {
  checkBrowserCooldown('reservation');
  const user=await ensureSubmissionUser();
  if(user.uid!==ownerUid)throw new Error('A sessão mudou. Reabra a finalização e tente novamente.');
  const phoneDigits=normalizeBrazilPhone(phone);
  if(!/^\d{10,13}$/.test(phoneDigits))throw new Error('Informe um WhatsApp com DDD, usando de 10 a 13 números.');
  const confirmationCode=newConfirmationCode(),now=serverTimestamp();
  const submissionDeviceId=getSubmissionDeviceId();
  const order={uid:user.uid,submissionDeviceId,confirmationCode,customerName,phone:phoneDigits,items,totalCents,deliveryMethod,address,pickupDetails,notes,marketingConsent,status:'Aguardando confirmação',statusHistory:['Aguardando confirmação'],stockApplied:false,stockRestored:false,createdAt:now,updatedAt:now};
  const orderRef=doc(db,'orders',orderId),limitRef=doc(db,'reservationLimits',phoneDigits),sessionLimitRef=doc(db,'reservationSessionLimits',submissionDeviceId);
  let savedOrder=await runTransaction(db,async transaction=>{
    const existing=await transaction.get(orderRef);
    if(existing.exists()){
      const saved=existing.data();
      if(saved.uid!==user.uid)throw new Error('Não foi possível reutilizar este código de solicitação.');
      if((saved.couponCode&&saved.couponCode!==couponCode)||(!couponCode&&saved.couponCode))throw new Error('Esta tentativa já foi iniciada com outro cupom. Atualize a página e envie novamente.');
      return {orderId,confirmationCode:saved.confirmationCode,status:saved.status,totalCents:saved.totalCents,couponReserved:saved.couponReserved===true};
    }
    transaction.set(orderRef,order);
    transaction.set(limitRef,{phone:phoneDigits,lastOrderId:orderId,lastSubmittedAt:now});
    transaction.set(sessionLimitRef,{deviceId:submissionDeviceId,lastOrderId:orderId,lastSubmittedAt:now});
    return {orderId,confirmationCode,status:order.status,totalCents,couponReserved:false};
  });
  if(couponCode&&!savedOrder.couponReserved){
    try{
      const couponResult=await reserveCouponForOrder(orderId,user.uid,{couponCode,couponPercent,subtotalCents});
      savedOrder={...savedOrder,totalCents:couponResult.totalCents,couponReserved:true};
    }catch(error){
      const saved=await getDoc(orderRef);
      if(saved.exists()&&saved.data().couponReserved===true&&saved.data().couponCode===couponCode)savedOrder={...savedOrder,totalCents:Number(saved.data().totalCents||totalCents),couponReserved:true};
      else{
        savedOrder={...savedOrder,totalCents:subtotalCents,couponUnavailable:true};
      }
      console.warn('A reserva foi salva sem o cupom porque seu limite foi atingido durante o envio.',error?.code||error?.message);
    }
  }
  markBrowserCooldown('reservation');
  return savedOrder;
}

async function reserveCouponForOrder(orderId,ownerUid,{couponCode,couponPercent,subtotalCents}) {
  const orderRef=doc(db,'orders',orderId),couponRef=doc(db,'coupons',couponCode);
  return runTransaction(db,async transaction=>{
    const [orderSnapshot,couponSnapshot]=await Promise.all([transaction.get(orderRef),transaction.get(couponRef)]);
    if(!orderSnapshot.exists()||!couponSnapshot.exists())throw new Error('Pedido ou cupom não encontrado.');
    const order=orderSnapshot.data(),coupon=couponSnapshot.data();
    if(order.uid!==ownerUid||order.status==='Cancelado'||order.status==='Concluído')throw new Error('O pedido não pode mais receber o cupom.');
    if(order.couponReserved===true&&order.couponCode===couponCode)return {totalCents:Number(order.totalCents)};
    if(order.couponCode)throw new Error('Este pedido já está associado a outro cupom.');
    const maxUses=coupon.maxUses==null?null:Number(coupon.maxUses);
    if(coupon.status!=='published'||Number(coupon.value)!==Number(couponPercent))throw new Error('O cupom deixou de estar disponível.');
    if(maxUses!==null&&Number(coupon.uses||0)+Number(coupon.reservedUses||0)>=maxUses)throw new Error('O limite de utilizações deste cupom foi atingido.');
    const subtotal=Number(subtotalCents);
    if(!Number.isSafeInteger(subtotal)||subtotal!==Number(order.totalCents)||subtotal<=0)throw new Error('O total do pedido mudou. Atualize a página e tente novamente.');
    const discount=Math.round(subtotal*Number(coupon.value)/100),discountedTotal=subtotal-discount;
    transaction.update(couponRef,{reservedUses:Number(coupon.reservedUses||0)+1,lastReservationId:orderId,updatedAt:serverTimestamp()});
    transaction.update(orderRef,{subtotalCents:subtotal,discountCents:discount,couponCode,couponPercent:Number(coupon.value),couponReserved:true,couponCounted:false,totalCents:discountedTotal,updatedAt:serverTimestamp()});
    return {totalCents:discountedTotal};
  });
}
async function createContactMessage({name,email,phone,subject,message,companyWebsite}) {
  if(companyWebsite)return {ignored:true};
  checkBrowserCooldown('contact');
  const user=await ensureSubmissionUser(),normalizedEmail=String(email||'').trim().toLowerCase();
  const submissionDeviceId=getSubmissionDeviceId();
  const messageRef=doc(collection(db,'messages')),now=serverTimestamp(),batch=writeBatch(db);
  const data={uid:user.uid,submissionDeviceId,name,email:normalizedEmail,subject,message,status:'Nova',createdAt:now,updatedAt:now};
  if(phone)data.phone=phone;
  batch.set(messageRef,data);
  batch.set(doc(db,'messageLimits',normalizedEmail),{email:normalizedEmail,lastMessageId:messageRef.id,lastSubmittedAt:now});
  batch.set(doc(db,'messageSessionLimits',submissionDeviceId),{deviceId:submissionDeviceId,lastMessageId:messageRef.id,lastSubmittedAt:now});
  await batch.commit();
  markBrowserCooldown('contact');
  return {messageId:messageRef.id};
}
function adminReservationAlertLink(code) {
  const text=`Olá! Acabei de enviar uma solicitação de reserva no site GRAÇA. Código: ${code}.`;
  return `https://wa.me/5563993051964?text=${encodeURIComponent(text)}`;
}
function notifyAdminOfNewReservation(order) {
  const label=`Nova reserva ${order.confirmationCode||order.id} · ${order.customerName||'cliente'}`;
  toast(label);
}

function updateCatalogSubscriptions() {
  productUnsubscribe?.();
  productCostUnsubscribe?.();
  categoryUnsubscribe?.();
  commentsUnsubscribe?.();
  productCosts = new Map();
  const productQuery = isAdmin
    ? collection(db, 'products')
    : query(collection(db, 'products'), where('active', '==', true));
  if (isAdmin) {
    productCostUnsubscribe = onSnapshot(collection(db, 'productCosts'), snapshot => {
      productCosts = new Map(snapshot.docs.map(item => [item.id, item.data()]));
      if ($('#adminContent') && ['products','analytics'].includes(adminTab)) renderAdminContent();
    }, error => console.error('Falha ao sincronizar custos privados dos produtos:', error));
  }
  productUnsubscribe = onSnapshot(productQuery, async snapshot => {
    if (isAdmin) await migrateLegacyProductCosts(snapshot);
    products = snapshot.docs.map(item => {
      const { cost: _legacyPrivateCost, ...publicData } = item.data();
      return { ...publicData, id: item.id };
    });
    catalogLoaded = true;
    renderProducts();
    renderCart();
    if (isAdmin && adminTab === 'products') renderAdminContent();
  }, error => {
    console.error('Falha ao carregar o catálogo do Firestore:', error);
    catalogLoaded = true;
    renderProducts();
    toast(friendlyFirestoreError(error));
  });
  const categoryQuery = isAdmin
    ? collection(db, 'categories')
    : query(collection(db, 'categories'), where('active', '==', true));
  categoryUnsubscribe = onSnapshot(categoryQuery, snapshot => {
    categoriesFromFirestore = snapshot.docs.map(item => item.data()).filter(item => item.active !== false).map(item => item.name).filter(Boolean);
    renderProducts();
  }, error => console.warn('Categorias não foram carregadas:', error));
  commentsUnsubscribe = onSnapshot(query(collection(db,'comments'),where('status','==','published'),orderBy('createdAt','desc'),limit(100)), snapshot => {
    firestoreComments = snapshot.docs.map(item=>({...item.data(),id:item.id}));
    renderComments();
    if(isAdmin&&adminTab==='comments'&&$('#adminContent'))renderAdminContent();
  }, error => console.warn('Comentários compartilhados ainda não estão disponíveis:',error));
}

async function migrateLegacyProductCosts(snapshot) {
  if (migratingLegacyProductCosts) return;
  const legacy = snapshot.docs.filter(item => Object.prototype.hasOwnProperty.call(item.data(), 'cost'));
  if (!legacy.length) return;
  migratingLegacyProductCosts = true;
  let migrated = 0;
  try {
    for (const item of legacy) {
      const productRef = doc(db, 'products', item.id), costRef = doc(db, 'productCosts', item.id);
      await runTransaction(db, async transaction => {
        const [currentProduct, currentCost] = await Promise.all([transaction.get(productRef), transaction.get(costRef)]);
        if (!currentProduct.exists() || !Object.prototype.hasOwnProperty.call(currentProduct.data(), 'cost')) return;
        const value = currentProduct.data().cost;
        const legacyValue = value == null ? null : Number(value);
        if (!currentCost.exists() || currentCost.data().cost !== legacyValue) {
          transaction.set(costRef, { cost: legacyValue, updatedAt: serverTimestamp() });
        }
        transaction.update(productRef, { cost: deleteField(), updatedAt: serverTimestamp() });
        migrated++;
      });
    }
    if (migrated) console.info(`Custos privados migrados para ${migrated} produto(s).`);
  } catch (error) {
    console.error('Falha ao proteger os custos antigos dos produtos:', error);
    toast('Não foi possível migrar todos os custos antigos. Confira as regras do Firebase e abra Produtos novamente.');
  } finally {
    migratingLegacyProductCosts = false;
  }
}

function subscribeUserData(user) {
  orderUnsubscribe?.();
  customerUnsubscribe?.();
  messageUnsubscribe?.();
  vipUnsubscribe?.();
  financeSettingsUnsubscribe?.();
  stopBenefitsSubscriptions();
  financeBaselineAt=null;
  orders = [];
  orderSnapshotPrimed = false;
  customers = [];
  messages = [];
  vipUsers = [];
  if (!user) return;
  const orderQuery = isAdmin
    ? query(collection(db, 'orders'), orderBy('createdAt','desc'), limit(250))
    : query(collection(db, 'orders'), where('uid', '==', user.uid), limit(100));
  orderUnsubscribe = onSnapshot(orderQuery, snapshot => {
    const incoming=orderSnapshotPrimed&&isAdmin?snapshot.docChanges().filter(change=>change.type==='added').map(change=>({id:change.doc.id,...change.doc.data()})).filter(order=>order.status==='Aguardando confirmação'):[];
    orders = snapshot.docs.map(item => normalizeOrder(item.id,item.data())).sort((a,b) => safeDate(b.createdAt) - safeDate(a.createdAt));
    orderSnapshotPrimed = true;
    if (isAdmin && $('#adminContent')) renderAdminContent();
    incoming.forEach(notifyAdminOfNewReservation);
  }, error => console.error('Falha ao sincronizar reservas:', error));
  if (isAdmin) {
    customerUnsubscribe = onSnapshot(query(collection(db, 'customers'), limit(500)), snapshot => {
      customers = snapshot.docs.map(item => ({ ...item.data(), id: item.id }));
      if ($('#adminContent') && adminTab === 'customers') renderAdminContent();
    }, error => console.error('Falha ao sincronizar clientes:', error));
    messageUnsubscribe = onSnapshot(query(collection(db, 'messages'), limit(500)), snapshot => {
      messages = snapshot.docs.map(item => ({ ...item.data(), id: item.id })).sort((a,b) => safeDate(b.createdAt)-safeDate(a.createdAt));
      if ($('#adminContent') && adminTab === 'messages') renderAdminContent();
    }, error => console.error('Falha ao sincronizar mensagens de contato:', error));
    vipUnsubscribe = onSnapshot(query(collection(db, 'vipUsers'), limit(1000)), snapshot => {
      vipUsers = snapshot.docs.map(item => ({ ...item.data(), id: item.id }));
      if ($('#adminContent') && adminTab === 'customers') renderAdminContent();
    }, error => console.error('Falha ao sincronizar clientes VIP:', error));
    financeSettingsUnsubscribe=onSnapshot(doc(db,'settings','finance'),snapshot=>{
      financeBaselineAt=snapshot.exists()&&snapshot.data().baselineAt?safeDate(snapshot.data().baselineAt):null;
      if($('#adminContent')&&['overview','orders','analytics'].includes(adminTab))renderAdminContent();
    },error=>console.error('Falha ao sincronizar o marco financeiro:',error));
  }
}

profileFor = function(user) {
  if (!user) return null;
  const saved = customers.find(c => c.uid === user.uid) || {};
  const label = user.displayName || saved.name || (user.email ? user.email.split('@')[0] : 'Visitante');
  return { ...saved, id:user.uid, uid:user.uid, name:label, email:user.email || '', phone:saved.phone || '',
    vip:Boolean(user.emailVerified&&!user.isAnonymous), emailVerified:Boolean(user.emailVerified), isAnonymous:Boolean(user.isAnonymous),
    marketingConsent:Boolean(saved.marketingConsent), address:saved.address || {}, created:saved.createdAt || new Date() };
};

saveCustomerProfile = async function(profile) {
  if (!profile?.uid || profile.isAnonymous || !profile.email) return;
  const data = {
    uid: profile.uid, name: String(profile.name || '').slice(0,120), email: profile.email,
    phone: String(profile.phone || '').slice(0,40), address: profile.address || {},
    marketingConsent: Boolean(profile.marketingConsent), updatedAt: serverTimestamp()
  };
  const ref = doc(db, 'customers', profile.uid);
  const existing = await getDoc(ref);
  if (!existing.exists()) data.createdAt = serverTimestamp();
  await setDoc(ref, data, { merge:true });
};

async function getVipMembership(user) {
  if(!user?.uid||user.isAnonymous||!user.emailVerified||!user.email)return null;
  const customerSnapshot=await getDoc(doc(db,'customers',user.uid));
  if(!customerSnapshot.exists())return null;
  const reference=doc(db,'vipUsers',user.uid);
  let snapshot=await getDoc(reference);
  if(snapshot.exists())return {...snapshot.data(),id:user.uid};
  const saved=customers.find(customer=>customer.uid===user.uid)||{};
  const member={uid:user.uid,name:String(user.displayName||saved.name||user.email.split('@')[0]).trim().slice(0,120),email:String(user.email).slice(0,254),phone:String(saved.phone||'').slice(0,40),status:'active',createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
  try{
    await setDoc(reference,member);
    return {...member,id:user.uid,createdAt:new Date(),updatedAt:new Date()};
  }catch(error){
    snapshot=await getDoc(reference).catch(()=>null);
    if(snapshot?.exists())return {...snapshot.data(),id:user.uid};
    throw error;
  }
}

async function getVipInviteUrl() {
  const setting=await getDoc(doc(db,'settings','vip'));
  return setting.exists()?String(setting.data().inviteUrl||''):'';
}

function announceVipAccess(user) {
  if(!user?.uid)return;
  const key=`graca_vip_welcome_seen_${user.uid}`;
  try{if(localStorage.getItem(key)==='1')return;localStorage.setItem(key,'1');}catch{}
  toast('Seu acesso à Comunidade VIP foi liberado!');
}

async function refreshVipAccessNotice(user) {
  const notice=$('#vipAccessNotice');if(!notice)return;
  notice.hidden=true;
  if(!user?.emailVerified||user.isAnonymous)return;
  try{
    const member=await getVipMembership(user);
    if(member?.status!=='active')return;
    const link=await getVipInviteUrl();
    vipInviteUrl=link;
    notice.hidden=false;
    notice.innerHTML=`<strong>Seu acesso à Comunidade VIP foi liberado!</strong><p>Você já pode acessar cupons, campanhas, novidades e o grupo exclusivo da GRAÇA.</p>${link?`<a class="mini-button" href="${htm(link)}" target="_blank" rel="noopener">ENTRAR NO GRUPO VIP ↗</a>`:'<span>O link do grupo está sendo preparado pela equipe.</span>'}`;
  }catch(error){console.warn('O aviso de acesso VIP ainda não está disponível:',error);}
}

renderProducts = function() {
  const productGrid=$('#productGrid'), categoryFilter=$('#categoryFilter'), featuredProducts=$('#featuredProducts');
  if(!productGrid&&!categoryFilter&&!featuredProducts)return;
  const term = ($('#searchInput')?.value || '').trim().toLowerCase();
  let cat = $('#categoryFilter')?.value || 'Todas';
  const sort = $('#sortFilter')?.value || 'featured';
  const categoriesList = ['Todas', ...new Set(activeProducts().map(p => String(p.category||'').trim()).filter(Boolean))].sort((a,b)=>a==='Todas'?-1:b==='Todas'?1:a.localeCompare(b,'pt-BR'));
  if(!categoriesList.includes(cat))cat='Todas';
  let list = activeProducts().filter(p => (cat === 'Todas' || String(p.category||'').trim() === cat) && (`${p.name||''} ${p.description||''} ${p.category||''}`).toLowerCase().includes(term));
  if (sort === 'price-asc') list.sort((a,b) => productCents(a)-productCents(b));
  if (sort === 'price-desc') list.sort((a,b) => productCents(b)-productCents(a));
  if (sort === 'name') list.sort((a,b) => String(a.name).localeCompare(String(b.name),'pt-BR'));
  if (sort === 'featured') list.sort((a,b) => Number(b.featured)-Number(a.featured));
  const card = (p,i) => {const photo=cloudinaryDeliveryUrl(p.imageUrl,700),soldOut=totalProductStock(p)<1;return `<article class="product-card${soldOut?' is-sold-out':''}" data-product="${htm(p.id)}"><div class="product-visual ${htm(p.color||'pink')}${photo?' has-photo':''}" data-mark="${htm(p.mark||'GRAÇA')}">${photo?`<img class="product-photo" src="${htm(photo)}" alt="${htm(p.name)}" loading="lazy">`:''}<span class="product-index">GMC / ${String(i+1).padStart(2,'0')}</span>${soldOut?'<span class="sold-out-badge">ESGOTADO</span>':''}<button class="quick-add" data-add="${htm(p.id)}" aria-label="${soldOut?'Produto esgotado':'Escolher '+htm(p.name)}" ${soldOut?'disabled':''}>${soldOut?'×':'+'}</button></div><div class="product-info"><div><h4>${htm(p.name)}</h4><p>${htm(String(p.category||'').toUpperCase())}</p></div><span class="product-price">${Number(p.discount||0)?`<del>${money(Number(p.price))}</del> `:''}<b>${money(productCents(p)/100)}</b></span></div></article>`;};
  const empty = catalogLoaded ? '<div class="empty-state">O CATÁLOGO ESTÁ SENDO PREPARADO PELA GRAÇA.</div>' : '<div class="empty-state">CARREGANDO A COLEÇÃO…</div>';
  if(productGrid)productGrid.innerHTML = list.length ? list.map(card).join('') : empty;
  if(categoryFilter&&categoryFilter.value!==cat)categoryFilter.value=cat;
  if(categoryFilter)categoryFilter.innerHTML = categoriesList.map(c => `<option value="${htm(c)}" ${c===cat?'selected':''}>${htm(c==='Todas'?'Todas as categorias':c)}</option>`).join('');
  const picks = activeProducts().filter(p => p.featured);
  if(featuredProducts)featuredProducts.innerHTML = picks.length ? picks.map(card).join('') : '<div class="empty-state">A curadoria será exibida aqui.</div>';
  $$('[data-product]').forEach(el => el.onclick = event => { if (!event.target.closest('[data-add]')) openProduct(el.dataset.product); });
  $$('[data-add]').forEach(button => button.onclick = event => { event.stopPropagation(); openProduct(button.dataset.add); });
};

openProduct = function(id) {
  const p = products.find(item => String(item.id) === String(id) && item.active !== false);
  if (!p) return toast('Este produto não está disponível.');
  const sizes=p.sizes?.length?p.sizes:['Único'];
  selectedSize = sizes.find(size=>stockForSize(p,size)>0) || sizes[0];
  const totalStock=totalProductStock(p);
  const gallery=galleryForProduct(p),photo=cloudinaryDeliveryUrl(gallery[0]?.imageUrl||p.imageUrl,1000);
  openModal(`<div class="product-detail"><div><div class="detail-art ${htm(p.color||'pink')}${photo?' has-photo':''}" id="detailMainPhoto">${photo?`<img class="detail-photo" src="${htm(photo)}" alt="${htm(p.name)}">`:htm(p.mark||'GRAÇA')}</div>${gallery.length>1?`<div class="product-gallery-thumbs">${gallery.map((image,index)=>`<button type="button" data-gallery-index="${index}" aria-label="Ver foto ${index+1} de ${htm(p.name)}"><img src="${htm(cloudinaryDeliveryUrl(image.imageUrl,150))}" alt=""></button>`).join('')}</div>`:''}</div><div><div class="section-kicker">GRAÇA / PEÇA</div><h2 id="modalTitle">${htm(p.name)}</h2><strong>${money(productCents(p)/100)}</strong><p>${htm(p.description||'')}</p><p class="fine-print">${totalStock<1?'<strong class="stock-sold-out">PRODUTO ESGOTADO</strong>':`ESTOQUE TOTAL: ${totalStock} UNIDADES`}</p><label class="fine-print" for="sizeChoice">ESCOLHA UMA VARIAÇÃO</label><div class="size-options" id="sizeChoice">${sizes.map(size=>{const quantity=stockForSize(p,size),outOfStock=quantity<1;return `<button type="button" data-size="${htm(size)}" class="${size===selectedSize?'selected':''}" ${outOfStock?'disabled':''}><span>${htm(size)}</span><small>${outOfStock?'ESGOTADO':`${quantity} DISPONÍVEIS`}</small></button>`;}).join('')}</div><button class="pill-button dark" id="detailAdd" ${totalStock<1||stockForSize(p,selectedSize)<1?'disabled':''}>${totalStock<1?'ESGOTADO':'ADICIONAR AO CARRINHO ↗'}</button></div></div>`);
  $$('[data-size]').forEach(button => button.onclick = () => { if(button.disabled)return;selectedSize=button.dataset.size; $$('[data-size]').forEach(item=>item.classList.toggle('selected',item===button));$('#detailAdd').disabled=stockForSize(p,selectedSize)<1; });
  $$('[data-gallery-index]').forEach(button=>button.onclick=()=>{const image=gallery[Number(button.dataset.galleryIndex)];const source=cloudinaryDeliveryUrl(image?.imageUrl,1000);if(!source)return;$('#detailMainPhoto').innerHTML=`<img class="detail-photo" src="${htm(source)}" alt="${htm(p.name)}">`;$$('[data-gallery-index]').forEach(item=>item.classList.toggle('active',item===button));});
  $('#detailAdd').onclick = () => { addToCart(p.id,selectedSize); closeModal(); openCart(); };
};

addToCart = function(id,size) {
  const p = products.find(item => String(item.id) === String(id) && item.active !== false);
  const available=p?stockForSize(p,size):0;
  if (!p || available < 1) return toast('Esta variação está esgotada.');
  const item = cart.find(entry => String(entry.id)===String(id) && entry.size===size);
  if (item) {if(item.qty>=available)return toast(`Há somente ${available} unidade(s) deste tamanho.`);item.qty+=1;} else cart.push({id,size,qty:1});
  set('cart',cart); renderCart(); toast('Peça adicionada ao carrinho.');
};

async function applyCartCoupon(code) {
  const normalized=normalizeCouponCode(code);
  if(!normalized){cartCoupon='';appliedCartCoupon=null;set('cartCoupon','');renderCart();toast('Cupom removido.');return false;}
  if(!/^[A-Z0-9_-]{3,30}$/.test(normalized)){appliedCartCoupon=null;return toast('Confira o código do cupom.'),false;}
  try{
    const membership=await getVipMembership(auth.currentUser);
    if(membership?.status!=='active'){appliedCartCoupon=null;renderCart();return toast('Os cupons publicados estão disponíveis para membros VIP ativos. Entre na sua conta VIP e tente novamente.'),false;}
    const snapshot=await getDoc(doc(db,'coupons',normalized));
    if(!snapshot.exists()){appliedCartCoupon=null;return toast('Cupom não encontrado ou não publicado.'),false;}
    const coupon=snapshot.data(),maxUses=coupon.maxUses==null?null:Number(coupon.maxUses);
    if(coupon.status!=='published'){appliedCartCoupon=null;return toast('Este cupom está como rascunho. Publique-o no painel para usar no carrinho.'),false;}
    if(!Number.isInteger(Number(coupon.value))||Number(coupon.value)<1||Number(coupon.value)>99){appliedCartCoupon=null;return toast('O desconto deste cupom está configurado incorretamente.'),false;}
    if(maxUses!==null&&Number(coupon.uses||0)+Number(coupon.reservedUses||0)>=maxUses){appliedCartCoupon=null;return toast('Este cupom atingiu o limite de utilizações.'),false;}
    cartCoupon=normalized;appliedCartCoupon={code:normalized,value:Number(coupon.value)};set('cartCoupon',normalized);renderCart();toast(`Cupom ${normalized} aplicado.`);return true;
  }catch(error){console.warn('Cupom não pôde ser validado:',error);appliedCartCoupon=null;return toast('Não foi possível validar o cupom agora. Tente novamente.'),false;}
}

function cartTotals() {
  const subtotalCents=cart.reduce((sum,item)=>{const product=products.find(candidate=>String(candidate.id)===String(item.id));return sum+(product?productCents(product)*Number(item.qty||0):0);},0);
  const coupon=appliedCartCoupon?.code===cartCoupon?appliedCartCoupon:null;
  const discountCents=coupon?Math.round(subtotalCents*coupon.value/100):0;
  return {subtotalCents,discountCents,totalCents:subtotalCents-discountCents,coupon};
}

renderCart = function() {
  $('#cartCount').textContent = cart.reduce((sum,item)=>sum+Number(item.qty||0),0);
  $('#cartItems').innerHTML = cart.length ? cart.map((item,index) => {
    const p=products.find(product=>String(product.id)===String(item.id));
    const available=p?stockForSize(p,item.size):0,oversold=Number(item.qty)>available;
    return `<div class="cart-line${oversold?' cart-line-unavailable':''}"><div class="cart-thumb">${cloudinaryDeliveryUrl(p?.imageUrl,180)?`<img src="${htm(cloudinaryDeliveryUrl(p.imageUrl,180))}" alt="" loading="lazy">`:htm(p?.mark||'✳')}</div><div><h4>${htm(p?.name||'Produto indisponível')}</h4><small>${htm(item.size)} · ${p?money(productCents(p)/100):'Atualize a coleção'}</small>${oversold?'<small class="stock-sold-out">ESTOQUE INSUFICIENTE · AJUSTE A QUANTIDADE</small>':''}<div class="qty-controls"><button data-q="${index}" data-delta="-1" aria-label="Diminuir quantidade">−</button>${Number(item.qty)}<button data-q="${index}" data-delta="1" aria-label="Aumentar quantidade" ${Number(item.qty)>=available?'disabled':''}>+</button></div></div><button data-rm="${index}" aria-label="Remover item">×</button></div>`;
  }).join('') : '<div class="empty-state">SEU CARRINHO ESTÁ VAZIO.</div>';
  const validCart = cart.every(item=>{const p=products.find(product=>String(product.id)===String(item.id)&&product.active!==false);return Boolean(p&&Number(item.qty)>0&&Number(item.qty)<=stockForSize(p,item.size));});
  const totals=cartTotals();
  $('#cartSummary').innerHTML = cart.length ? `<form id="couponForm" class="coupon-form"><label for="couponInput">CUPOM DE DESCONTO VIP</label><div><input id="couponInput" name="coupon" maxlength="30" value="${htm(cartCoupon)}" placeholder="Ex.: GRACA10" autocomplete="off"><button id="applyCoupon" class="mini-button" type="submit">APLICAR</button></div><small id="couponStatus" class="${totals.coupon?'coupon-ok':''}" aria-live="polite">${totals.coupon?`${htm(totals.coupon.code)} aplicado: ${totals.coupon.value}% de desconto.`:cartCoupon?'Confirme o código para aplicar o desconto.':'Códigos publicados para membros VIP ativos.'}</small></form><div class="total"><span>SUBTOTAL</span><strong>${money(totals.subtotalCents/100)}</strong></div>${totals.discountCents?`<div class="total"><span>DESCONTO ${htm(totals.coupon?.code||'')}</span><strong>−${money(totals.discountCents/100)}</strong></div>`:''}<div class="total"><span>VALOR ESTIMADO</span><strong>${money(totals.totalCents/100)}</strong></div><p class="fine-print">A solicitação não é uma venda nem confirma a reserva. A disponibilidade será verificada pela equipe.</p>${validCart?'':'<p class="stock-sold-out">Uma das variações não tem mais estoque suficiente. Ajuste o carrinho para continuar.</p>'}<button id="checkoutBtn" class="pill-button dark" ${validCart?'':'disabled'}>SOLICITAR RESERVA ↗</button>` : '';
  $$('[data-q]').forEach(button=>button.onclick=()=>{const index=Number(button.dataset.q),item=cart[index],qty=Number(item.qty)+Number(button.dataset.delta),product=products.find(p=>String(p.id)===String(item.id));if(qty<1)cart.splice(index,1);else if(button.dataset.delta==='1'&&qty>stockForSize(product,item.size))return toast('Não há mais unidades deste tamanho no estoque.');else item.qty=qty;set('cart',cart);renderCart();});
  $$('[data-rm]').forEach(button=>button.onclick=()=>{cart.splice(Number(button.dataset.rm),1);set('cart',cart);renderCart();});
  $('#couponForm')?.addEventListener('submit',event=>{event.preventDefault();void applyCartCoupon(new FormData(event.currentTarget).get('coupon'));});
  $('#checkoutBtn')?.addEventListener('click',checkout);
};

function checkout() {}
checkout = function() {
  if (!cart.length || savingReservation) return;
  const unavailable=cart.find(item=>{const product=products.find(candidate=>String(candidate.id)===String(item.id)&&candidate.active!==false);return !product||Number(item.qty)<1||Number(item.qty)>stockForSize(product,item.size);});
  if(unavailable)return toast('Uma variação está sem estoque suficiente. Atualize o carrinho antes de enviar.');
  if(cartCoupon&&appliedCartCoupon?.code!==cartCoupon){void applyCartCoupon(cartCoupon);toast('Confirme o cupom antes de enviar a solicitação.');return;}
  const basket = cart.map(item=>({ ...item }));
  const preview = basket.map(item=>{const p=products.find(product=>String(product.id)===String(item.id));return `<li>${htm(p?.name||'Produto')} · ${htm(item.size)} · ${Number(item.qty)} un. · ${p?money(productCents(p)*Number(item.qty)/100):'indisponível'}</li>`;}).join('');
  const totals=cartTotals();
  closeCart();
  openModal(`<div class="section-kicker">RESERVA / PEDIDO</div><h2 id="modalTitle">SOLICITAR RESERVA.</h2><p>Você pode continuar como visitante. Informe seu nome e WhatsApp para a GRAÇA confirmar disponibilidade e combinar os próximos passos.</p><div class="reservation-summary"><strong>RESUMO</strong><ul>${preview}</ul><div class="total"><span>SUBTOTAL</span><strong>${money(totals.subtotalCents/100)}</strong></div>${totals.discountCents?`<div class="total"><span>DESCONTO (${htm(totals.coupon.code)})</span><strong>−${money(totals.discountCents/100)}</strong></div>`:''}<div class="total"><span>VALOR ESTIMADO</span><strong>${money(totals.totalCents/100)}</strong></div></div><form id="reservationForm" class="modal-form"><label class="contact-honeypot" aria-hidden="true">Site<input name="website" tabindex="-1" autocomplete="off"></label><label>SEU NOME<input name="customerName" autocomplete="name" maxlength="120" required></label><label>WHATSAPP<input name="phone" type="tel" autocomplete="tel" maxlength="40" placeholder="(63) 9 0000-0000" required></label><label>COMO PREFERE RECEBER?<select name="deliveryMethod" id="deliveryMethod"><option value="Retirada">Retirada</option><option value="Entrega">Entrega</option></select></label><div id="deliveryAddress" class="address-fields" hidden><strong>ENDEREÇO DE ENTREGA</strong><label>CEP<input name="zip" autocomplete="postal-code" maxlength="12"></label><div class="modal-grid"><label>RUA<input name="street" autocomplete="address-line1" maxlength="120"></label><label>NÚMERO<input name="number" maxlength="20"></label></div><label>BAIRRO<input name="district" maxlength="80"></label><div class="modal-grid"><label>CIDADE<input name="city" maxlength="80"></label><label>ESTADO<input name="state" maxlength="2"></label></div></div><label>DETALHE PARA RETIRADA (OPCIONAL)<input name="pickupDetails" maxlength="160" placeholder="Ex.: horário preferido"></label><label>OBSERVAÇÃO (OPCIONAL)<textarea name="notes" rows="3" maxlength="500"></textarea></label><label class="consent-row"><input name="marketingConsent" type="checkbox"> Quero receber novidades e ofertas. Opcional; não é necessário para processar a reserva.</label><p class="fine-print">Nome e WhatsApp serão usados para analisar esta solicitação e falar sobre a reserva. A loja ainda precisa confirmar a disponibilidade. Nenhum pagamento será solicitado nesta etapa.</p><button class="pill-button dark" id="submitReservation">ENVIAR SOLICITAÇÃO ↗</button></form>`);
  const method=$('#deliveryMethod'), address=$('#deliveryAddress');
  const toggleAddress=()=>{const delivery=method.value==='Entrega';address.hidden=!delivery;for(const name of ['zip','street','number','district','city','state'])address.querySelector(`[name="${name}"]`).required=delivery;};
  method.onchange=toggleAddress; toggleAddress();
  $('#reservationForm').onsubmit=async event=>{
    event.preventDefault();
    if (savingReservation) return;
    if (basket.length>6) return toast('Divida a solicitação em até seis combinações de produto e variação.');
    const formElement=event.currentTarget,form=new FormData(formElement), name=String(form.get('customerName')).trim(), phone=String(form.get('phone')).trim();
    if (!name || !phone) return toast('Preencha seu nome e WhatsApp.');
    if(!/^\d{10,13}$/.test(normalizeBrazilPhone(phone)))return toast('Informe seu WhatsApp com DDD, usando de 10 a 13 números.');
    if(String(form.get('website')||'').trim())return;
    let items;
    try {
      items=basket.map(item=>{
        const p=products.find(product=>String(product.id)===String(item.id));
        if(!p||p.active===false)throw new Error('Um item deixou de estar disponível. Revise o carrinho.');
        if(!p.sizes?.includes(item.size))throw new Error('Uma variação mudou. Revise o carrinho.');
        return {productId:String(p.id),name:String(p.name).slice(0,160),size:String(item.size).slice(0,40),quantity:Number(item.qty),unitPriceCents:productCents(p)};
      });
    } catch(error) { toast(error.message||'Revise os itens do carrinho.');return; }
    const deliveryMethod=String(form.get('deliveryMethod'));
    const addressData=deliveryMethod==='Entrega'?{zip:String(form.get('zip')).trim(),street:String(form.get('street')).trim(),number:String(form.get('number')).trim(),district:String(form.get('district')).trim(),city:String(form.get('city')).trim(),state:String(form.get('state')).trim().toUpperCase()}:{};
    if(deliveryMethod==='Entrega'&&Object.values(addressData).some(value=>!value))return toast('Complete o endereço de entrega.');
    savingReservation=true; const button=$('#submitReservation');button.disabled=true;button.textContent='ENVIANDO…';
    try {
      const user=await ensureSubmissionUser();
      const coupon=appliedCartCoupon?.code===cartCoupon?appliedCartCoupon:null;
      const cartFingerprint=JSON.stringify({items:items.map(item=>[item.productId,item.size,item.quantity]),coupon:coupon?.code||''});
      const savedDraft=get('pendingReservation',null);
      let orderId=savedDraft?.fingerprint===cartFingerprint&&savedDraft?.uid===user.uid?savedDraft.orderId:'';
      if(!orderId){orderId=doc(collection(db,'orders')).id;set('pendingReservation',{fingerprint:cartFingerprint,uid:user.uid,orderId});}
      const savedOrder=await createReservationRequest({orderId,uid:user.uid,customerName:name,phone,items,totalCents:totals.subtotalCents,subtotalCents:totals.subtotalCents,discountCents:totals.discountCents,couponCode:coupon?.code||'',couponPercent:coupon?.value||0,deliveryMethod,address:addressData,pickupDetails:String(form.get('pickupDetails')||'').trim().slice(0,160),notes:String(form.get('notes')||'').trim().slice(0,500),marketingConsent:form.get('marketingConsent')==='on'});
      if(!savedOrder?.orderId||!savedOrder?.confirmationCode)throw new Error('A solicitação não retornou uma confirmação válida. Tente novamente.');
      void notifyAdminPushForOrder(savedOrder.orderId,user).catch(error=>console.warn('A reserva foi salva, mas o aviso externo não pôde ser enviado:',error));
      cart=[];cartCoupon='';set('cart',cart);set('cartCoupon','');renderCart();
      appliedCartCoupon=null;
      localStorage.removeItem('graca_pendingReservation');
      closeModal();
      openModal(`<div class="section-kicker">SOLICITAÇÃO REGISTRADA</div><h2 id="modalTitle">RECEBEMOS SEU PEDIDO.</h2><div class="confirmation-code">${htm(savedOrder.confirmationCode)}</div><p>O status é <strong>${htm(savedOrder.status||'Aguardando confirmação')}</strong>. A equipe da GRAÇA vai verificar o estoque e conversar com você pelo WhatsApp.</p><p>${items.map(item=>`${htm(item.name)} · ${htm(item.size)} · ${item.quantity} un.`).join('<br>')}</p><p>Valor estimado: <strong>${money(Number(savedOrder.totalCents||totals.totalCents)/100)}</strong><br>Modalidade: <strong>${htm(deliveryMethod)}</strong></p>${savedOrder.couponUnavailable?'<p class="vip-access-notice"><strong>O limite deste cupom foi atingido durante o envio.</strong><br>A solicitação foi registrada pelo valor normal, sem desconto.</p>':''}<p class="fine-print">Esta solicitação não é uma compra concluída nem uma reserva confirmada automaticamente. Nenhum pagamento será solicitado nesta etapa.</p><a class="pill-button dark" href="${htm(adminReservationAlertLink(savedOrder.confirmationCode))}" target="_blank" rel="noopener">AVISAR A EQUIPE PELO WHATSAPP ↗</a><p class="fine-print">O WhatsApp abrirá uma mensagem pronta. Toque em enviar para avisar a equipe.</p><button class="mini-button" id="reservationDone">VOLTAR À LOJA</button>`);
      $('#reservationDone').onclick=closeModal;
    } catch(error) {
      console.error('Falha ao enviar solicitação de reserva:',error);
      button.disabled=false;button.textContent='ENVIAR SOLICITAÇÃO ↗';toast(friendlyReservationError(error));
    } finally { savingReservation=false; }
  };
};

trackOrder = function() {
  if (!currentUser) return toast('Entre ou faça uma nova reserva neste dispositivo para consultar o status.');
  const list=orders.map(order=>`<article class="order-card"><strong>${htm(order.confirmationCode||order.id)} · ${htm(order.status)}</strong><span>${money(displayTotal(order))}</span><small>${safeDate(order.createdAt).toLocaleString('pt-BR')}</small></article>`).join('');
  openModal(`<div class="section-kicker">RESERVAS</div><h2 id="modalTitle">ACOMPANHE SEU PEDIDO.</h2>${list||'<div class="empty-state">AINDA NÃO HÁ RESERVAS NESTA CONTA OU NESTE DISPOSITIVO.</div>'}<p class="fine-print">Por privacidade, só mostramos solicitações vinculadas à sessão deste dispositivo.</p>`);
};

orderHistory = function() { trackOrder(); };
vipForm = function() { accountModal('signup'); };
clientMenu = async function() {
  const user=auth.currentUser;
  if(!user||user.isAnonymous||!user.emailVerified)return accountModal('login');
  let member=null,inviteUrl='';
  try{member=await getVipMembership(user);if(member?.status==='active')inviteUrl=await getVipInviteUrl();}
  catch(error){console.warn('Não foi possível carregar o link VIP para o painel:',error);}
  const vipCard=member?.status==='active'
    ? `<section class="vip-dashboard-card"><strong>Seu acesso à Comunidade VIP está liberado.</strong><p>Cupons, campanhas, novidades e o grupo exclusivo da GRAÇA.</p>${inviteUrl?`<a class="mini-button primary" href="${htm(inviteUrl)}" target="_blank" rel="noopener">ABRIR GRUPO NO WHATSAPP ↗</a>`:'<span class="fine-print">O link do grupo está sendo preparado.</span>'}</section>`
    : '<section class="vip-dashboard-card"><strong>Acesso VIP pausado.</strong><p>Fale com a equipe da GRAÇA para conferir sua conta.</p></section>';
  openModal(`<div class="section-kicker">MY GRAÇA</div><h2 id="modalTitle">MINHA CONTA</h2>${vipCard}<div class="client-menu-list"><button data-member="vip">VER BENEFÍCIOS VIP</button><button data-member="orders">STATUS DO PEDIDO</button><button data-member="profile">PERFIL</button><button data-member="logout">SAIR</button></div>`);
  $$('[data-member]').forEach(button=>button.onclick=async()=>{const action=button.dataset.member;if(action==='vip')vipPage();if(action==='orders')orderHistory();if(action==='profile')profileEditor();if(action==='logout'){await signOut(auth);currentUser=null;isAdmin=false;memberNav();closeModal();}});
};
vipPage = async function() {
  const user=auth.currentUser;
  if(!user||user.isAnonymous||!user.emailVerified)return accountModal('login','A área VIP exige uma conta com e-mail confirmado. O cadastro é opcional para reservar.');
  openModal('<div class="section-kicker">COMUNIDADE VIP</div><h2 id="modalTitle">BENEFÍCIOS DA GRAÇA.</h2><div id="vipMembershipState" class="vip-access-notice">CONFERINDO SEU ACESSO…</div><div id="vipOffers" class="vip-offers"><div class="empty-state">CARREGANDO BENEFÍCIOS…</div></div>');
  try {
    const member=await getVipMembership(user);
    if(!$('#vipOffers'))return;
    if(member?.status!=='active'){$('#vipMembershipState').innerHTML='<strong>Seu acesso à Comunidade VIP está pausado.</strong><p>Fale com a equipe da GRAÇA para conferir o cadastro.</p>';$('#vipOffers').innerHTML='';return;}
    vipInviteUrl=await getVipInviteUrl().catch(()=> '');
    $('#vipMembershipState').innerHTML=`<strong>Seu acesso à Comunidade VIP está liberado.</strong><p>Cupons publicados, campanhas, novidades e acesso ao grupo da GRAÇA.</p>${vipInviteUrl?`<a class="pill-button dark" href="${htm(vipInviteUrl)}" target="_blank" rel="noopener">ENTRAR NO GRUPO VIP ↗</a>`:'<span>O link do grupo está sendo preparado pela equipe.</span>'}`;
    const renderOffers=()=>{
      const box=$('#vipOffers');if(!box)return;
      const offers=[...vipCouponData.map(offer=>({...offer,kind:'Cupom'})),...vipCampaignData.map(offer=>({...offer,kind:'Campanha'}))];
      box.innerHTML=offers.length?offers.map(offer=>`<article class="vip-offer"><span class="section-kicker">${htm(offer.kind)}</span><h3>${htm(offer.title||offer.code||'Benefício GRAÇA')}</h3><p>${htm(offer.description||(offer.value?`${offer.value}% de desconto. Confira as condições com a equipe.`:''))}</p>${offer.code?`<strong class="offer-code">${htm(offer.code)}</strong>`:''}</article>`).join(''):'<div class="empty-state">AINDA NÃO HÁ BENEFÍCIOS PUBLICADOS.</div>';
    };
    let vipCouponData=[],vipCampaignData=[];
    vipOfferUnsubscribers=[
      onSnapshot(query(collection(db,'coupons'),where('status','==','published'),limit(50)),snapshot=>{vipCouponData=snapshot.docs.map(d=>({id:d.id,...d.data()}));renderOffers();},error=>{console.error(error);renderOffers();}),
      onSnapshot(query(collection(db,'campaigns'),where('status','==','published'),limit(50)),snapshot=>{vipCampaignData=snapshot.docs.map(d=>({id:d.id,...d.data()}));renderOffers();},error=>{console.error(error);renderOffers();})
    ];
  } catch(error) {console.error(error);const state=$('#vipMembershipState');if(state)state.innerHTML='<strong>Não foi possível confirmar o acesso VIP.</strong><p>Tente novamente em alguns instantes.</p>';const box=$('#vipOffers');if(box)box.innerHTML='';}
};

function whatsappLink(order) {
  let number=String(order.phone||'').replace(/\D/g,'');if(number&&!number.startsWith('55'))number='55'+number;
  if(!number)return '—';
  const text=`Olá, ${order.customerName}! Aqui é a GRAÇA. Sobre sua solicitação ${order.confirmationCode||order.id}: podemos confirmar os itens e combinar os próximos passos.`;
  return `<a class="mini-button" href="https://wa.me/${number}?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">ABRIR WHATSAPP ↗</a>`;
}

function renderAdminOrders() {
  const visibleOrders=orders.filter(isVisibleAfterFinanceReset),pending=visibleOrders.filter(order=>order.status==='Aguardando confirmação').length;
  const rows=visibleOrders.map(order=>`<tr><td><button class="mini-button" data-order-details="${htm(order.id)}">${htm(order.confirmationCode||order.id)}</button></td><td>${htm(order.customerName)}</td><td>${safeDate(order.createdAt).toLocaleString('pt-BR')}</td><td>${money(order.status==='Concluído'?Number(order.saleTotalCents)/100:displayTotal(order))}</td><td><span class="status ${order.status==='Aguardando confirmação'?'pending':''}">${htm(order.status)}</span></td><td>${whatsappLink(order)}</td><td>${order.status==='Entregue'?`<button class="mini-button primary" data-close-order="${htm(order.id)}">FINALIZAR PEDIDO</button>`:order.status==='Concluído'?'<span class="fine-print">PEDIDO FINALIZADO</span>':`<select data-order-status="${htm(order.id)}"><option value="">Atualizar…</option>${reservationStatuses.filter(status=>status!==order.status&&allowedNextStatus(order,status)).map(status=>`<option value="${htm(status)}">${htm(status)}</option>`).join('')}</select>`}</td></tr>`).join('');
  $('#adminContent').innerHTML=`<div class="section-kicker">RESERVAS / TEMPO REAL</div><h2>PEDIDOS</h2><div class="admin-cards"><div class="metric"><span>AGUARDANDO CONFIRMAÇÃO</span><strong>${pending}</strong></div><div class="metric"><span>SOLICITAÇÕES ATIVAS</span><strong>${visibleOrders.length}</strong></div><div class="metric"><span>VENDAS ENCERRADAS</span><strong>${visibleOrders.filter(order=>order.status==='Concluído').length}</strong></div></div>${rows?`<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>CÓDIGO</th><th>CLIENTE</th><th>DATA</th><th>VALOR</th><th>STATUS</th><th>WHATSAPP</th><th>AÇÃO</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<div class="empty-state">NENHUMA SOLICITAÇÃO RECEBIDA.</div>'}${financeBaselineAt?'<p class="fine-print">Pedidos concluídos ou cancelados anteriores à redefinição foram arquivados da visão do painel. Os registros permanecem salvos para consulta e auditoria.</p>':''}<p class="fine-print">Solicitações pendentes não reduzem estoque. A confirmação valida e atualiza o estoque em uma transação. Para finalizar, marque o pedido como entregue e use o botão FINALIZAR PEDIDO; informe canal e forma de pagamento.</p>`;
  $$('[data-order-details]').forEach(button=>button.onclick=()=>showOrderDetails(orders.find(order=>order.id===button.dataset.orderDetails)));
  $$('[data-close-order]').forEach(button=>button.onclick=()=>closeOrderDialog(button.dataset.closeOrder));
  $$('[data-order-status]').forEach(select=>select.onchange=async()=>{if(!select.value)return;select.disabled=true;try{await changeReservationStatus(select.dataset.orderStatus,select.value);toast('Status atualizado.');}catch(error){console.error(error);toast(friendlyFirestoreError(error));select.disabled=false;}});
}

function allowedNextStatus(order,next) {
  const states={
    'Aguardando confirmação':['Reserva confirmada','Cancelado'],
    'Reserva confirmada':['Em preparação','Cancelado'],
    'Em preparação':order.deliveryMethod==='Retirada'?['Disponível para retirada','Cancelado']:['Em rota de entrega','Cancelado'],
    'Disponível para retirada':['Entregue','Cancelado'],
    'Em rota de entrega':['Entregue','Cancelado']
  };
  return (states[order.status]||[]).includes(next);
}

function showOrderDetails(order) {
  if(!order)return;
  const lines=(order.items||[]).map(item=>{const quantity=Number(item.quantity??item.qty??0),priceCents=Number(item.unitPriceCents??Math.round(Number(item.unitPrice||0)*100));return `<li>${htm(item.name||item.productName||item.productId||item.id)} · ${htm(item.size)} · ${quantity} un. · ${money(priceCents*quantity/100)}</li>`;}).join('');
  const addr=order.deliveryMethod==='Entrega'?order.address:{};
  const saleDetails=order.status==='Concluído'?`<p class="sale-record"><strong>Venda encerrada:</strong> ${money(Number(order.saleTotalCents)/100)}<br><strong>Canal:</strong> ${htm(order.salesChannel)} · <strong>Pagamento:</strong> ${htm(order.paymentMethod)}<br>${Number(order.installmentCount)>1?`${Number(order.installmentCount)} parcelas: ${money(Number(order.installmentValueCents)/100)} × ${Number(order.installmentCount)-1} + parcela final de ${money(Number(order.finalInstallmentValueCents)/100)}`:'Pagamento em parcela única'}<br><strong>Encerrado em:</strong> ${safeDate(order.closedAt).toLocaleString('pt-BR')}</p>`:'';
  openModal(`<div class="section-kicker">${htm(order.confirmationCode||order.id)}</div><h2 id="modalTitle">DETALHES DA SOLICITAÇÃO.</h2><p><strong>${htm(order.customerName)}</strong><br>${htm(order.phone)} · ${whatsappLink(order)}</p><p>${htm(order.status||'Registro legado')} · ${safeDate(order.createdAt).toLocaleString('pt-BR')}</p><ul class="order-detail-items">${lines}</ul><p><strong>Valor estimado ou registrado:</strong> ${money(displayTotal(order))}<br><strong>Modalidade:</strong> ${htm(order.deliveryMethod||order.delivery||'Não registrada')}</p>${order.deliveryMethod==='Entrega'?`<p>${htm(addr.street)}, ${htm(addr.number)} · ${htm(addr.district)}<br>${htm(addr.city)} / ${htm(addr.state)} · ${htm(addr.zip)}</p>`:''}${order.pickupDetails?`<p><strong>Retirada:</strong> ${htm(order.pickupDetails)}</p>`:''}${order.notes?`<p><strong>Observações:</strong> ${htm(order.notes)}</p>`:''}${saleDetails}<p class="fine-print">Consentimento para novidades: ${order.marketingConsent?'sim':'não'}.</p><h3>HISTÓRICO</h3><ol>${(order.statusHistory||[order.status||'Registro anterior']).map(status=>`<li>${htm(status)}</li>`).join('')}</ol>`);
}

function closeOrderDialog(orderId) {
  const order=orders.find(item=>item.id===orderId);
  if(!order||order.status!=='Entregue')return toast('Só é possível encerrar uma venda depois da entrega.');
  const total=(displayTotal(order)).toFixed(2);
  openModal(`<div class="section-kicker">VENDA / ${htm(order.confirmationCode||order.id)}</div><h2 id="modalTitle">FINALIZAR PEDIDO.</h2><p>Informe onde a venda foi realizada e a forma de pagamento. O valor final pode ser ajustado antes de salvar.</p><form id="saleClosureForm" class="modal-form"><label>CANAL DA VENDA<select name="salesChannel" required>${salesChannels.map(channel=>`<option value="${htm(channel)}">${htm(channel)}</option>`).join('')}</select></label><label>FORMA DE PAGAMENTO<select name="paymentMethod" required>${paymentMethods.map(method=>`<option value="${htm(method)}">${htm(method)}</option>`).join('')}</select></label><label>VALOR FINAL DA VENDA (R$)<input name="saleTotal" type="number" min="0.01" max="1000000" step="0.01" value="${htm(total)}" required></label><div id="installmentFields" hidden><label>QUANTIDADE DE PARCELAS<select name="installmentCount">${Array.from({length:11},(_,index)=>index+2).map(count=>`<option value="${count}">${count} parcelas</option>`).join('')}</select></label><p id="installmentPreview" class="installment-preview" aria-live="polite"></p></div><p class="fine-print">A finalização registra canal, pagamento e valor no histórico do pedido.</p><button class="pill-button dark" id="confirmSaleClosure">CONFIRMAR FINALIZAÇÃO ↗</button></form>`);
  const form=$('#saleClosureForm'),method=form.elements.paymentMethod,count=form.elements.installmentCount,amount=form.elements.saleTotal,fields=$('#installmentFields'),preview=$('#installmentPreview');
  const syncInstallments=()=>{const parcelado=method.value==='Cartão de crédito parcelado';fields.hidden=!parcelado;if(!parcelado)return;const cents=Math.max(0,Math.round(Number(amount.value||0)*100)),parts=Number(count.value||2),each=Math.floor(cents/parts),last=cents-each*(parts-1);preview.textContent=`${parts-1} parcela(s) de ${money(each/100)} e a última de ${money(last/100)} · total ${money(cents/100)}`;};
  method.onchange=syncInstallments;count.onchange=syncInstallments;amount.oninput=syncInstallments;syncInstallments();
  form.onsubmit=async event=>{event.preventDefault();const cents=Math.round(Number(amount.value)*100),installments=method.value==='Cartão de crédito parcelado'?Number(count.value):1;if(!Number.isInteger(cents)||cents<1||cents>100000000||installments<1||installments>12)return toast('Confira o valor final e a quantidade de parcelas.');const button=$('#confirmSaleClosure');button.disabled=true;button.textContent='FINALIZANDO…';try{await finalizeReservationSale(orderId,{salesChannel:String(form.elements.salesChannel.value),paymentMethod:String(method.value),saleTotalCents:cents,installmentCount:installments});closeModal();toast('Pedido finalizado e venda registrada.');}catch(error){console.error(error);toast(friendlyFirestoreError(error));button.disabled=false;button.textContent='CONFIRMAR FINALIZAÇÃO ↗';}};
}

async function finalizeReservationSale(orderId,sale) {
  const orderRef=doc(db,'orders',orderId);
  await runTransaction(db,async transaction=>{
    const snapshot=await transaction.get(orderRef);
    if(!snapshot.exists())throw new Error('Pedido não encontrado.');
    const order=snapshot.data();
    if(order.status!=='Entregue'||order.salesChannel||order.closedAt)throw new Error('O pedido precisa estar entregue e ainda não encerrado.');
    if(!salesChannels.includes(sale.salesChannel)||!paymentMethods.includes(sale.paymentMethod))throw new Error('Selecione um canal e uma forma de pagamento válidos.');
    const couponRef=order.couponCode?doc(db,'coupons',order.couponCode):null;
    const couponSnapshot=couponRef?await transaction.get(couponRef):null;
    const installmentValueCents=Math.floor(sale.saleTotalCents/sale.installmentCount);
    const finalInstallmentValueCents=sale.saleTotalCents-installmentValueCents*(sale.installmentCount-1);
    transaction.update(orderRef,{
      ...sale,installmentValueCents,finalInstallmentValueCents,
      status:'Concluído',statusHistory:[...(order.statusHistory||[]),'Concluído'],
      ...(order.couponCode?{couponReserved:false,couponCounted:true}:{}),
      closedAt:serverTimestamp(),updatedAt:serverTimestamp()
    });
    if(couponSnapshot?.exists()){
      const coupon=couponSnapshot.data(),wasReserved=order.couponReserved===true,wasCounted=order.couponCounted===true;
      transaction.update(couponRef,{
        uses:Number(coupon.uses||0)+(wasCounted?0:1),
        reservedUses:Math.max(0,Number(coupon.reservedUses||0)-(wasReserved?1:0)),
        updatedAt:serverTimestamp()
      });
    }
  });
}

async function changeReservationStatus(orderId,nextStatus) {
  const orderRef=doc(db,'orders',orderId);
  await runTransaction(db,async transaction=>{
    const snapshot=await transaction.get(orderRef);
    if(!snapshot.exists())throw new Error('Solicitação não encontrada.');
    const order={...snapshot.data(),id:snapshot.id};
    if(!allowedNextStatus(order,nextStatus))throw new Error('Esta mudança de status não é permitida.');
    const releaseCoupon=nextStatus==='Cancelado'&&order.couponReserved===true&&Boolean(order.couponCode);
    const couponRef=releaseCoupon?doc(db,'coupons',order.couponCode):null;
    const couponSnapshot=couponRef?await transaction.get(couponRef):null;
    const grouped=new Map();
    for(const item of order.items||[]){const key=JSON.stringify([item.productId,String(item.size||'Único')]),current=grouped.get(key)||{productId:item.productId,size:String(item.size||'Único'),quantity:0};current.quantity+=Number(item.quantity);grouped.set(key,current);}
    const productIds=[...new Set([...grouped.values()].map(item=>item.productId))];
    const productRefs=productIds.map(id=>doc(db,'products',id));
    const productSnapshots=[];
    for(const ref of productRefs)productSnapshots.push(await transaction.get(ref));
    const willConfirm=nextStatus==='Reserva confirmada';
    const willCancel=nextStatus==='Cancelado'&&order.stockApplied===true&&!order.stockRestored;
    if(willConfirm) {
      for(let i=0;i<productSnapshots.length;i++){
        const productSnapshot=productSnapshots[i],product=productSnapshot.data(),productGroups=[...grouped.values()].filter(item=>item.productId===productRefs[i].id);
        if(!productSnapshot.exists()||product.active===false)throw new Error(`Produto indisponível: ${product?.name||productRefs[i].id}.`);
        for(const item of productGroups){
          if(!product.sizes?.includes(item.size)||stockForSize(product,item.size)<item.quantity)throw new Error(`Estoque insuficiente no tamanho ${item.size} para ${product.name}. Atualize as quantidades por tamanho no cadastro do produto.`);
        }
      }
      productSnapshots.forEach((snapshot,index)=>{
        const product=snapshot.data(),sizeStock=product.stockBySize&&typeof product.stockBySize==='object'&&!Array.isArray(product.stockBySize)?{...product.stockBySize}:{[product.sizes?.[0]||'Único']:Number(product.stock||0)};
        for(const item of [...grouped.values()].filter(entry=>entry.productId===productRefs[index].id))sizeStock[item.size]=Number(sizeStock[item.size]||0)-item.quantity;
        const stock=Object.values(sizeStock).reduce((sum,value)=>sum+Number(value||0),0);
        transaction.update(productRefs[index],{stockBySize:sizeStock,stock,updatedAt:serverTimestamp()});
      });
    }
    if(willCancel)productSnapshots.forEach((snapshot,index)=>{if(snapshot.exists()){
      const product=snapshot.data(),sizeStock=product.stockBySize&&typeof product.stockBySize==='object'&&!Array.isArray(product.stockBySize)?{...product.stockBySize}:{[product.sizes?.[0]||'Único']:Number(product.stock||0)};
      for(const item of [...grouped.values()].filter(entry=>entry.productId===productRefs[index].id))sizeStock[item.size]=Number(sizeStock[item.size]||0)+item.quantity;
      const stock=Object.values(sizeStock).reduce((sum,value)=>sum+Number(value||0),0);
      transaction.update(productRefs[index],{stockBySize:sizeStock,stock,updatedAt:serverTimestamp()});
    }});
      const updated={status:nextStatus,statusHistory:[...(order.statusHistory||[order.status]),nextStatus],updatedAt:serverTimestamp()};
    if(willConfirm){updated.stockApplied=true;updated.confirmedAt=serverTimestamp();}
    if(willCancel){updated.stockApplied=false;updated.stockRestored=true;updated.cancelledAt=serverTimestamp();}
    if(releaseCoupon)updated.couponReserved=false;
    transaction.update(orderRef,updated);
    if(couponSnapshot?.exists()){
      const coupon=couponSnapshot.data();
      transaction.update(couponRef,{reservedUses:Math.max(0,Number(coupon.reservedUses||0)-1),updatedAt:serverTimestamp()});
    }
  });
}

function renderAdminProducts() {
  const transferableLegacyProducts=migrationCandidates.filter(product=>isCloudinaryUrl(product.imageUrl)&&isCloudinaryPublicId(product.imagePublicId));
  const filtered=products.filter(product=>`${product.name||''} ${product.category||''}`.toLowerCase().includes(adminProductSearch.trim().toLowerCase()));
  const rows=filtered.map(product=>`<tr><td>${cloudinaryDeliveryUrl(product.imageUrl,180)?`<img class="admin-product-photo" src="${htm(cloudinaryDeliveryUrl(product.imageUrl,180))}" alt="${htm(product.name)}" loading="lazy">`:''}${htm(product.name)}</td><td>${htm(product.category||'')}</td><td>${money(productCents(product)/100)}</td><td>${Number(product.stock||0)}</td><td>${product.seededExample?'EXEMPLO · REVISAR':product.active===false?'DESATIVADO':'ATIVO'}</td><td><div class="admin-actions"><button class="mini-button" data-product-edit="${htm(product.id)}">EDITAR</button><button class="mini-button" data-product-active="${htm(product.id)}">${product.active===false?'PUBLICAR':'DESATIVAR'}</button><button class="mini-button danger" data-product-delete="${htm(product.id)}">EXCLUIR</button></div></td></tr>`).join('');
  const listing=rows?`<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>PRODUTO</th><th>CATEGORIA</th><th>PREÇO</th><th>ESTOQUE</th><th>STATUS</th><th>AÇÃO</th></tr></thead><tbody>${rows}</tbody></table></div>`:`<div class="empty-state">${products.length?'NENHUM PRODUTO CORRESPONDE À BUSCA.':'NENHUM PRODUTO CADASTRADO NO FIRESTORE.'}</div>`;
  $('#adminContent').innerHTML=`<div class="section-kicker">CATÁLOGO / FIRESTORE</div><h2>PRODUTOS</h2><div class="admin-toolbar"><span>${products.length} produtos no Firestore</span><div><button id="cloudinarySetup" class="mini-button">CONFIGURAR UPLOAD</button> <button id="newProduct" class="mini-button primary">+ NOVO PRODUTO</button></div></div><p class="fine-print">As fotos são salvas no Cloudinary. Produtos de exemplo ficam ocultos até serem revisados. Excluir remove apenas o produto e o custo privado; registros de pedidos permanecem preservados.</p><div class="admin-filter-bar"><label>BUSCAR POR NOME OU CATEGORIA<input id="adminProductSearch" type="search" value="${htm(adminProductSearch)}" placeholder="Ex.: Jaqueta, Blazer..."></label></div><div class="admin-toolbar"><button id="importExampleProducts" class="mini-button">IMPORTAR ${exampleProductTemplates.length} RASCUNHOS COM FOTOS</button></div>${transferableLegacyProducts.length?'<button id="importLegacyProducts" class="mini-button">IMPORTAR CATÁLOGO DESTE NAVEGADOR</button>':''}${listing}<div id="cloudinaryEndpointStatus" class="fine-print"></div>`;
  $('#newProduct').onclick=()=>productEditor();
  $('#cloudinarySetup').onclick=configureCloudinaryUpload;
  $('#importExampleProducts').onclick=()=>importExampleProducts();
  $$('[data-product-edit]').forEach(button=>button.onclick=()=>productEditor(button.dataset.productEdit));
  $('#adminProductSearch').oninput=event=>{adminProductSearch=event.target.value;renderAdminProducts();const input=$('#adminProductSearch');input?.focus();input?.setSelectionRange(adminProductSearch.length,adminProductSearch.length);};
  $$('[data-product-active]').forEach(button=>button.onclick=()=>toggleProductActive(button.dataset.productActive));
  $$('[data-product-delete]').forEach(button=>button.onclick=()=>deleteProduct(button.dataset.productDelete));
  $('#importLegacyProducts')?.addEventListener('click',async()=>{
    const names=transferableLegacyProducts.map(product=>product.name).join('\n');
    if(!confirm(`Importar ${transferableLegacyProducts.length} produto(s) com foto já enviada ao Cloudinary?\n\n${names}\n\nOs produtos serão criados como rascunhos ocultos. Itens já existentes com o mesmo ID não serão substituídos.`))return;
    try{for(const source of transferableLegacyProducts){const id=String(source.id);const existing=await getDoc(doc(db,'products',id));if(existing.exists())continue;const {id:_localId,createdAt:_oldCreatedAt,...fields}=source;await setDoc(doc(db,'products',id),{...fields,active:false,stock:Number(source.stock||0),sizes:source.sizes?.length?source.sizes:['Único'],createdAt:serverTimestamp(),updatedAt:serverTimestamp()});await saveCategory(source.category);}toast('Catálogo compatível importado como rascunho, sem substituir produtos existentes.');}
    catch(error){console.error(error);toast(friendlyFirestoreError(error));}
  });
}

async function toggleProductActive(id) {
  if(!isAdmin)return toast('Somente a equipe autorizada pode alterar o catálogo.');
  const product=products.find(item=>String(item.id)===String(id));if(!product)return;
  try{await updateDoc(doc(db,'products',String(id)),{active:product.active===false,updatedAt:serverTimestamp()});toast(product.active===false?'Produto publicado no catálogo.':'Produto desativado sem apagar os dados.');}
  catch(error){console.error(error);toast(friendlyFirestoreError(error));}
}

async function deleteProduct(id) {
  if(!isAdmin)return toast('Somente a equipe autorizada pode remover produtos.');
  const product=products.find(item=>String(item.id)===String(id));if(!product)return;
  if(!confirm(`Excluir permanentemente “${product.name}” do catálogo e do custo privado? O histórico dos pedidos permanece preservado.`))return;
  try{const batch=writeBatch(db);batch.delete(doc(db,'products',String(id)));batch.delete(doc(db,'productCosts',String(id)));await batch.commit();toast('Produto removido. O histórico dos pedidos continua guardado.');}
  catch(error){console.error(error);toast(friendlyFirestoreError(error));}
}

async function uploadProductPhoto(source) {
  if(!isAdmin||!auth.currentUser?.emailVerified)throw new Error('Entre em uma conta de administrador com e-mail confirmado.');
  const endpoint=await getCloudinaryWorkerEndpoint();
  const body=new FormData();
  if(source instanceof File){
    if(!['image/jpeg','image/png','image/webp'].includes(source.type)||source.size<1||source.size>CLOUDINARY_CONFIG.maxImageBytes)throw new Error('Use uma foto JPEG, PNG ou WebP de até 5 MB.');
    body.append('file',source,source.name);
  }else if(typeof source==='string'){
    let url;try{url=new URL(source.trim());}catch{throw new Error('Cole um endereço direto de imagem HTTPS válido.');}
    if(url.protocol!=='https:'||url.username||url.password||(url.port&&url.port!=='443')||!url.hostname.includes('.')||/(localhost|\.local|\.internal|\.test)$/i.test(url.hostname)||/^\d{1,3}(?:\.\d{1,3}){3}$/.test(url.hostname))throw new Error('Use um link HTTPS público, sem senha, porta especial ou endereço local.');
    body.append('sourceUrl',url.href);
  }else throw new Error('Escolha um arquivo ou informe um endereço HTTPS de imagem.');
  const token=await getIdToken(auth.currentUser,true);
  const response=await fetch(endpoint,{method:'POST',headers:{Authorization:`Bearer ${token}`},body});
  let result={};try{result=await response.json();}catch{}
  if(!response.ok){
    throw new Error(String(result.error||'')||'O Worker Cloudinary recusou o envio. Confira se foi publicado e se seus segredos estão configurados.');
  }
  if(!isCloudinaryUrl(result.secure_url)||!isCloudinaryPublicId(result.public_id))throw new Error('O Cloudinary enviou a foto, mas retornou uma URL ou um ID inválido para esta conta. Confira a configuração do Worker.');
  return {imageUrl:result.secure_url,imagePublicId:result.public_id};
}

async function importExampleProducts() {
  if(!isAdmin)return toast('Somente uma conta autorizada pode importar produtos.');
  if(importingExamples)return toast('Uma importação já está em andamento.');
  const missing=exampleProductTemplates.filter(item=>!isCloudinaryUrl(item.imageUrl)||!isCloudinaryPublicId(item.imagePublicId));
  const existing=[];
  for(const item of exampleProductTemplates){const snapshot=await getDoc(doc(db,'products',item.id));if(snapshot.exists())existing.push(item.name);}
  const toImport=exampleProductTemplates.filter(item=>isCloudinaryUrl(item.imageUrl)&&isCloudinaryPublicId(item.imagePublicId)&&!existing.includes(item.name));
  if(missing.length)return toast(`${missing.length} imagem(ns) de exemplo ainda não têm URL segura no Cloudinary.`);
  if(!toImport.length)return toast(existing.length?'Os produtos de exemplo já existem.':'Não há imagens Cloudinary válidas para importar.');
  const preview=toImport.map(item=>`• ${item.name}`).join('\n');
  if(!confirm(`Importar ${toImport.length} produto(s) como rascunho?\n\n${preview}\n\nAs fotos já estão no Cloudinary. Preços estimados aleatórios e estoque de 5 a 50 unidades serão gerados. Os itens ficarão ocultos até você revisar e publicar.`))return;
  if(importingExamples)return toast('Uma importação já está em andamento.');
  let created=0;importingExamples=true;
  try{
    for(const item of toImport){
      const image={imageUrl:item.imageUrl,imagePublicId:item.imagePublicId};
      const steps=Math.floor((item.priceMaxCents-item.priceMinCents)/500);
      const priceCents=item.priceMinCents+Math.floor(Math.random()*(steps+1))*500;
      const stock=Math.floor(Math.random()*46)+5;
      const product={
        name:item.name,category:item.category,price:priceCents/100,discount:0,stock,
        sizes:item.sizes,active:false,featured:false,description:item.description,
        imageUrl:image.imageUrl,imagePublicId:image.imagePublicId,
        imageGallery:(item.imageGallery?.length?item.imageGallery:[image]).slice(0,5),color:item.color,mark:item.mark,
        seededExample:true,createdAt:serverTimestamp(),updatedAt:serverTimestamp()
      };
      const ref=doc(db,'products',item.id);
      const didCreate=await runTransaction(db,async transaction=>{const snapshot=await transaction.get(ref);if(snapshot.exists())return false;transaction.set(ref,product);return true;});
      if(!didCreate)continue;
      await saveCategory(item.category);
      created++;
    }
    toast(`${created} produto(s) de exemplo importado(s) como rascunho. Revise preço e estoque antes de publicar.`);
  }catch(error){
    console.error('Falha na importação de exemplos:',error);
    toast(`${created} rascunho(s) importado(s). Falha no próximo envio: ${error.message||'verifique os segredos e a URL do Worker Cloudinary'}`);
  }finally{importingExamples=false;}
}

function renderAdminMessages() {
  const rows=messages.map(message=>`<tr><td>${safeDate(message.createdAt).toLocaleString('pt-BR')}</td><td>${htm(message.name)}</td><td><a href="mailto:${htm(message.email)}">${htm(message.email)}</a></td><td>${htm(message.phone||'—')}</td><td>${messageWhatsappLink(message)}</td><td>${htm(message.subject)}</td><td>${htm(message.message)}</td><td><select data-message-status="${htm(message.id)}"><option ${message.status==='Nova'?'selected':''}>Nova</option><option ${message.status==='Em atendimento'?'selected':''}>Em atendimento</option><option ${message.status==='Concluída'?'selected':''}>Concluída</option></select></td><td><button class="mini-button danger" data-delete-message="${htm(message.id)}">EXCLUIR</button></td></tr>`).join('');
  $('#adminContent').innerHTML=`<div class="section-kicker">ATENDIMENTO / TEMPO REAL</div><h2>MENSAGENS DE CONTATO</h2><div class="admin-toolbar"><span>${messages.length} contato(s) registrado(s). Os limitadores de envio serão preservados.</span><button class="mini-button danger" id="deleteAllContacts" ${messages.length?'':'disabled'}>EXCLUIR TODOS OS CONTATOS</button></div>${rows?`<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>DATA</th><th>NOME</th><th>E-MAIL</th><th>WHATSAPP</th><th>AÇÃO</th><th>ASSUNTO</th><th>MENSAGEM</th><th>STATUS</th><th>AÇÕES</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<div class="empty-state">NENHUMA MENSAGEM RECEBIDA.</div>'}`;
  $$('[data-message-status]').forEach(select=>select.onchange=async()=>{const message=messages.find(item=>item.id===select.dataset.messageStatus);if(!message)return;select.disabled=true;try{await updateDoc(doc(db,'messages',message.id),{status:select.value,updatedAt:serverTimestamp()});}catch(error){toast(friendlyFirestoreError(error));select.disabled=false;}});
  $$('[data-delete-message]').forEach(button=>button.onclick=()=>deleteAdminMessage(button.dataset.deleteMessage));
  $('#deleteAllContacts').onclick=()=>openProtectedBulkDeleteDialog('messages');
}

async function deleteAdminMessage(messageId) {
  if(!isAdmin||!messageId||!confirm('Excluir esta mensagem de contato? Esta ação não pode ser desfeita.'))return;
  try{await deleteDoc(doc(db,'messages',messageId));toast('Mensagem excluída.');}
  catch(error){console.error(error);toast(friendlyFirestoreError(error));}
}

function messageWhatsappLink(message) {
  let number=String(message.phone||'').replace(/\D/g,'');if(number&&!number.startsWith('55'))number='55'+number;
  if(number.length<10||number.length>13)return '<span class="fine-print">SEM NÚMERO</span>';
  const text=`Olá, ${String(message.name||'').trim()||'tudo bem'}? Aqui é a equipe GRAÇA. Recebemos sua mensagem sobre “${String(message.subject||'atendimento').slice(0,80)}”. Como podemos ajudar?`;
  return `<a class="mini-button" href="https://wa.me/${number}?text=${encodeURIComponent(text)}" target="_blank" rel="noopener noreferrer" aria-label="Conversar com ${htm(message.name)} pelo WhatsApp">WHATSAPP ↗</a>`;
}

function getAdminPassersby() {
  const customerUids=new Set(customers.map(customer=>String(customer.uid||customer.id||'')));
  const customerPhones=new Set(customers.map(customer=>normalizeBrazilPhone(customer.phone)).filter(Boolean));
  const grouped=new Map();
  for(const order of orders){
    const phone=normalizeBrazilPhone(order.phone),uid=String(order.uid||'');
    if((uid&&customerUids.has(uid))||(phone&&customerPhones.has(phone)))continue;
    const key=phone?`phone:${phone}`:`uid:${uid||order.id}`;
    const current=grouped.get(key)||{key,name:order.customerName||'Visitante',phone:order.phone||'',count:0,latest:order};
    current.count++;
    if(safeDate(order.createdAt)>safeDate(current.latest.createdAt)){current.latest=order;current.name=order.customerName||current.name;current.phone=order.phone||current.phone;}
    grouped.set(key,current);
  }
  return [...grouped.values()].sort((a,b)=>safeDate(b.latest.createdAt)-safeDate(a.latest.createdAt));
}

let adminCustomerFilter='all',adminCustomerSort='recent',adminCustomerPage=1;

function customerSearchText(value) {
  return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
}

function getAdminCustomerDirectory() {
  const accounts=new Map();
  for(const customer of customers){
    const uid=String(customer.uid||customer.id||'');
    accounts.set(uid,{key:`account:${uid}`,uid,customer,member:null});
  }
  for(const member of vipUsers){
    const uid=String(member.uid||member.id||'');
    const entry=accounts.get(uid)||{key:`account:${uid}`,uid,customer:null,member:null};
    entry.member=member;accounts.set(uid,entry);
  }
  const directory=[...accounts.values()].map(entry=>{
    const {customer,member,uid}=entry;
    const requests=orders.filter(order=>String(order.uid||'')===uid).sort((a,b)=>safeDate(b.createdAt)-safeDate(a.createdAt));
    const latest=requests[0];
    return {...entry,type:member?.status==='active'?'vip':'customer',
      name:customer?.name||member?.name||latest?.customerName||'Cliente',
      email:customer?.email||member?.email||'',phone:customer?.phone||member?.phone||latest?.phone||'',
      createdAt:customer?.createdAt||member?.createdAt||latest?.createdAt,
      count:requests.length,latest,requests};
  });
  for(const visitor of getAdminPassersby()){
    const phone=normalizeBrazilPhone(visitor.phone);
    const requests=orders.filter(order=>phone?normalizeBrazilPhone(order.phone)===phone:String(order.uid||'')===String(visitor.latest.uid||''));
    directory.push({...visitor,type:'visitor',email:'',createdAt:visitor.latest.createdAt,requests});
  }
  return directory;
}

function renderAdminCustomers() {
  const directory=getAdminCustomerDirectory();
  const needle=customerSearchText(adminVipSearch.trim()),digits=normalizeBrazilPhone(adminVipSearch);
  const counts={all:directory.length,vip:0,customer:0,visitor:0};
  directory.forEach(entry=>counts[entry.type]++);
  const filtered=directory.filter(entry=>{
    if(adminCustomerFilter!=='all'&&entry.type!==adminCustomerFilter)return false;
    const searchable=customerSearchText([entry.name,entry.email,entry.phone,...entry.requests.map(order=>`${order.confirmationCode||order.id} ${order.status||''}`)].join(' '));
    return searchable.includes(needle)||(digits.length>=4&&normalizeBrazilPhone(entry.phone).includes(digits));
  });
  filtered.sort((a,b)=>adminCustomerSort==='name'?a.name.localeCompare(b.name,'pt-BR'):
    adminCustomerSort==='orders'?b.count-a.count:safeDate(b.createdAt)-safeDate(a.createdAt));
  const pageSize=12,pages=Math.max(1,Math.ceil(filtered.length/pageSize));
  adminCustomerPage=Math.min(Math.max(1,adminCustomerPage),pages);
  const offset=(adminCustomerPage-1)*pageSize,visible=filtered.slice(offset,offset+pageSize);
  const rows=visible.map(entry=>{
    const {customer,member}=entry;
    const typeName=entry.type==='vip'?'VIP':entry.type==='visitor'?'Passante':'Cliente';
    const observation=entry.type==='vip'?'Membro da Comunidade VIP':entry.type==='visitor'?`${entry.count} ${entry.count===1?'solicitação':'solicitações'} de reserva`:member?.status==='removed'?'Acesso VIP removido':'Conta cadastrada';
    const latest=entry.latest?`${entry.latest.confirmationCode||entry.latest.id} · ${entry.latest.status||''}`:'';
    const phone=normalizeBrazilPhone(entry.phone),whatsapp=/^\d{10,13}$/.test(phone)?`<a href="https://wa.me/${phone.length<=11?'55':''}${phone}" target="_blank" rel="noopener noreferrer">Abrir WhatsApp ↗</a>`:'';
    const vipAction=member?`<button type="button" data-vip-status="${htm(member.uid||member.id)}" data-next-status="${member.status==='active'?'removed':'active'}">${member.status==='active'?'REMOVER VIP':'REATIVAR VIP'}</button>`:'';
    const deleteAction=customer?`<button type="button" class="customer-delete-action" data-delete-customer="${htm(customer.uid||customer.id)}">Excluir cadastro</button>`:'';
    const actions=whatsapp||vipAction||deleteAction?`<details class="customer-row-actions"><summary aria-label="Ações para ${htm(entry.name)}">Gerenciar <span aria-hidden="true">⌄</span></summary><div>${whatsapp}${vipAction}${deleteAction}</div></details>`:'<span class="fine-print">Sem ações</span>';
    return `<tr><td><div class="customer-identity"><span class="customer-avatar" aria-hidden="true">${htm(entry.name.trim().charAt(0).toLocaleUpperCase('pt-BR'))}</span><strong>${htm(entry.name)}</strong></div></td><td>${entry.email?`<a href="mailto:${htm(entry.email)}">${htm(entry.email)}</a>`:'<span class="customer-muted">—</span>'}</td><td class="customer-phone">${htm(entry.phone||'—')}</td><td><span class="customer-type customer-type-${entry.type}">${typeName}</span></td><td><span>${htm(observation)}</span>${entry.count&&entry.type!=='visitor'?`<small>${entry.count} ${entry.count===1?'solicitação':'solicitações'}</small>`:''}${latest?`<small class="customer-order-note">${htm(latest)}</small>`:''}</td><td class="customer-date">${entry.createdAt?safeDate(entry.createdAt).toLocaleDateString('pt-BR'):'—'}</td><td>${actions}</td></tr>`;
  }).join('');
  $('#adminContent').innerHTML=`<section class="customer-directory"><div class="section-kicker">GRAÇA / RELACIONAMENTO</div><div class="customer-directory-heading"><div><h2>Gestão de clientes</h2><p>Clientes, membros VIP e passantes em um só lugar.</p></div><div class="customer-heading-actions"><button id="vipInviteSetup" class="mini-button">Link do grupo</button><button id="newVipMember" class="mini-button primary">+ Cadastrar VIP</button></div></div><div class="customer-search-row"><label for="adminVipSearch">BUSCAR CLIENTES<input id="adminVipSearch" type="search" value="${htm(adminVipSearch)}" placeholder="Buscar por nome, e-mail, telefone ou pedido…"></label></div><div class="customer-controls"><div class="customer-filter-tabs" role="group" aria-label="Filtrar clientes">${[['all','Todos'],['vip','VIP'],['customer','Clientes'],['visitor','Passantes']].map(([key,label])=>`<button type="button" data-customer-filter="${key}" aria-pressed="${adminCustomerFilter===key}" class="${adminCustomerFilter===key?'active':''}">${label} <span>${counts[key]}</span></button>`).join('')}</div><label class="customer-sort">Ordenar por<select id="adminCustomerSort"><option value="recent" ${adminCustomerSort==='recent'?'selected':''}>Mais recentes</option><option value="name" ${adminCustomerSort==='name'?'selected':''}>Nome A–Z</option><option value="orders" ${adminCustomerSort==='orders'?'selected':''}>Mais solicitações</option></select></label></div><div class="customer-table-card"><div class="admin-table-wrap"><table class="customer-directory-table"><caption class="sr-only">Clientes, membros VIP e passantes com solicitações</caption><thead><tr><th scope="col">Nome</th><th scope="col">E-mail</th><th scope="col">Telefone / WhatsApp</th><th scope="col">Status</th><th scope="col">Observação</th><th scope="col">Cadastro</th><th scope="col">Ações</th></tr></thead><tbody>${rows||'<tr><td colspan="7" class="customer-empty">Nenhum cliente encontrado. Tente outro nome, telefone ou filtro.</td></tr>'}</tbody></table></div></div><div class="customer-directory-footer"><span>${filtered.length?`Mostrando ${offset+1}–${offset+visible.length} de ${filtered.length}`:'Nenhum resultado'} ${filtered.length===1?'cliente':'clientes'}</span><nav class="customer-pagination" aria-label="Páginas de clientes"><button id="customerPagePrevious" class="mini-button" ${adminCustomerPage<=1?'disabled':''}>Anterior</button><span aria-current="page">${adminCustomerPage} / ${pages}</span><button id="customerPageNext" class="mini-button" ${adminCustomerPage>=pages?'disabled':''}>Próxima</button></nav></div><details class="customer-data-settings"><summary>Gestão de cadastros</summary><p class="fine-print">Remover VIP mantém o cadastro. Excluir o cadastro remove também a associação VIP; a conta de login e os pedidos permanecem.</p><button class="mini-button danger" id="resetCustomerProfiles" ${(customers.length||vipUsers.length)?'':'disabled'}>REDEFINIR PERFIS E VIPS</button><p class="fine-print">A busca considera até 500 contas e as 250 solicitações mais recentes sincronizadas pelo painel.</p></details></section>`;
  $('#adminVipSearch').oninput=event=>{adminVipSearch=event.target.value;adminCustomerPage=1;renderAdminCustomers();const input=$('#adminVipSearch');input?.focus();};
  $$('[data-customer-filter]').forEach(button=>button.onclick=()=>{adminCustomerFilter=button.dataset.customerFilter;adminCustomerPage=1;renderAdminCustomers();});
  $('#adminCustomerSort').onchange=event=>{adminCustomerSort=event.target.value;adminCustomerPage=1;renderAdminCustomers();};
  $('#customerPagePrevious').onclick=()=>{adminCustomerPage--;renderAdminCustomers();};
  $('#customerPageNext').onclick=()=>{adminCustomerPage++;renderAdminCustomers();};
  $('#vipInviteSetup').onclick=configureVipInvite;
  $('#newVipMember').onclick=manualVipEditor;
  $('#resetCustomerProfiles').onclick=()=>openProtectedBulkDeleteDialog('customers');
  $$('[data-vip-status]').forEach(button=>button.onclick=()=>updateVipMemberStatus(button.dataset.vipStatus,button.dataset.nextStatus));
  $$('[data-delete-customer]').forEach(button=>button.onclick=()=>deleteCustomerRecord(button.dataset.deleteCustomer));
}
async function deleteCustomerRecord(uid) {
  if(!isAdmin||!uid)return;
  const customer=customers.find(item=>(item.uid||item.id)===uid);
  const label=customer?.name||customer?.email||uid;
  if(!confirm(`Excluir a ficha de ${label} e sua associação VIP, se houver? A conta de login, os pedidos e o histórico financeiro permanecerão. Esta ação não pode ser desfeita.`))return;
  try{const batch=writeBatch(db);batch.delete(doc(db,'customers',uid));batch.delete(doc(db,'vipUsers',uid));await batch.commit();toast('Ficha do cliente e associação VIP excluídas. Conta de login e pedidos foram preservados.');}
  catch(error){console.error(error);toast(friendlyFirestoreError(error));}
}

function bulkDeleteSettings(kind) {
  if(kind==='messages')return {
    title:'EXCLUIR TODOS OS CONTATOS.',
    phrase:'EXCLUIR TODOS OS CONTATOS',
    collections:['messages'],
    warning:'Esta ação apaga todas as mensagens e contatos do painel. Os limitadores de envio serão mantidos, e contas de clientes, pedidos e logins não serão alterados.'
  };
  return {
    title:'REDEFINIR PERFIS E VIPS.',
    phrase:'REDEFINIR PERFIS E VIPS',
    collections:['customers','vipUsers'],
    warning:'Esta ação apaga as fichas de clientes do Firestore e todas as associações VIP. As contas de login no Firebase Authentication continuam existindo, mas os dados de perfil e os vínculos VIP serão removidos.'
  };
}

async function collectProtectedBulkDeleteSnapshot(kind) {
  const names=bulkDeleteSettings(kind).collections;
  const snapshots=await Promise.all(names.map(name=>getDocs(collection(db,name))));
  return Object.fromEntries(names.map((name,index)=>[name,snapshots[index].docs]));
}

function protectedBulkDeleteCount(snapshot) {
  return Object.values(snapshot).reduce((total,documents)=>total+documents.length,0);
}

function protectedBulkSnapshotUnchanged(previous,current) {
  return Object.keys(previous||{}).every(name=>{
    const before=previous[name]||[],after=current[name]||[];
    if(before.length!==after.length)return false;
    const values=new Map(after.map(item=>[item.id,JSON.stringify(serializeResetValue(item.data()))]));
    return before.every(item=>values.get(item.id)===JSON.stringify(serializeResetValue(item.data())));
  });
}

function renderProtectedBulkBackup(snapshot,{changed=false}={}) {
  if(pendingProtectedBulkDelete?.downloadUrl)URL.revokeObjectURL(pendingProtectedBulkDelete.downloadUrl);
  const kind=pendingProtectedBulkDelete?.kind,settings=bulkDeleteSettings(kind),user=auth.currentUser;
  const payload={
    project:'GRAÇA | Gente, Moda e Comunidade',
    exportedAt:new Date().toISOString(),
    action:kind==='messages'?'Exclusão de mensagens de contato':'Redefinição de perfis e associações VIP',
    notice:kind==='messages'?'As mensagens serão apagadas; limitadores de envio, clientes e pedidos serão preservados.':'Os perfis e vínculos VIP serão apagados; contas do Firebase Authentication, pedidos e histórico financeiro serão preservados.',
    collections:Object.fromEntries(settings.collections.map(name=>[name,(snapshot[name]||[]).map(item=>({id:item.id,data:serializeResetValue(item.data())}))]))
  };
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'});
  const downloadUrl=URL.createObjectURL(blob),filename=`graca-copia-${kind}-${new Date().toISOString().replace(/[:.]/g,'-')}.json`;
  pendingProtectedBulkDelete={kind,snapshot,downloadUrl,filename,backupDownloaded:false,userId:user?.uid||''};
  const total=protectedBulkDeleteCount(snapshot);
  const counts=settings.collections.map(name=>`${name}: ${(snapshot[name]||[]).length}`).join(' · ');
  const panel=$('#protectedBulkBackupPanel');if(!panel)return;
  if(total===0){panel.innerHTML='<div class="empty-state">Não há registros para apagar. Nenhum dado foi alterado.</div>';return;}
  panel.innerHTML=`<div class="reset-backup-ready"><strong>${changed?'Os registros mudaram após a cópia anterior.':'Cópia de segurança pronta.'}</strong><p>${total} registro(s) nesta ação. Baixe a cópia mais recente antes de continuar.</p><p class="fine-print">${htm(counts)}</p><a class="mini-button primary" id="downloadProtectedBulkBackup" href="${downloadUrl}" download="${htm(filename)}">BAIXAR CÓPIA JSON</a><p id="protectedBulkBackupStatus" class="fine-print" aria-live="polite">Confira se o arquivo foi salvo antes de continuar.</p><button class="mini-button danger" id="confirmProtectedBulkDelete" type="button" disabled>${kind==='messages'?'EXCLUIR TODOS OS CONTATOS':'REDEFINIR PERFIS E VIPS'}</button></div>`;
  $('#downloadProtectedBulkBackup').onclick=()=>{
    if(!pendingProtectedBulkDelete)return;
    pendingProtectedBulkDelete.backupDownloaded=true;
    $('#protectedBulkBackupStatus').textContent='Download iniciado. Confira se o arquivo foi salvo antes de apagar os registros.';
    $('#confirmProtectedBulkDelete').disabled=false;
  };
  $('#confirmProtectedBulkDelete').onclick=()=>void executeProtectedBulkDelete();
}

async function prepareProtectedBulkDelete() {
  const button=$('#prepareProtectedBulkDelete'),panel=$('#protectedBulkBackupPanel');
  if(!isAdmin||!auth.currentUser?.email||auth.currentUser.isAnonymous)return toast('Entre novamente na conta administrativa para continuar.');
  button.disabled=true;button.textContent='PREPARANDO CÓPIA…';panel.innerHTML='<p class="fine-print">Carregando os registros selecionados…</p>';
  try{
    if(!await hasAdminAccess(auth.currentUser))throw new Error('Esta conta não possui autorização administrativa.');
    const snapshot=await collectProtectedBulkDeleteSnapshot(pendingProtectedBulkDelete.kind);
    renderProtectedBulkBackup(snapshot);
  }catch(error){console.error('Falha ao preparar cópia antes da limpeza:',error);panel.innerHTML=`<p class="stock-sold-out">Não foi possível preparar a cópia: ${htm(friendlyFirestoreError(error))}</p>`;}
  finally{button.disabled=false;button.textContent='PREPARAR CÓPIA DE SEGURANÇA';}
}

async function executeProtectedBulkDelete() {
  const pending=pendingProtectedBulkDelete,form=$('#protectedBulkDeleteForm'),button=$('#confirmProtectedBulkDelete');
  if(!pending||!pending.backupDownloaded||!form||!button)return toast('Baixe a cópia de segurança antes de continuar.');
  const settings=bulkDeleteSettings(pending.kind),values=new FormData(form);
  const confirmation=String(values.get('confirmation')||'').trim(),password=String(values.get('password')||'');
  if(confirmation!==settings.phrase)return toast(`Digite exatamente ${settings.phrase} para confirmar.`);
  if(!password)return toast('Digite a senha da conta administrativa.');
  const status=$('#protectedBulkDeleteProgress');button.disabled=true;button.textContent='CONFERINDO E APAGANDO…';
  try{
    const user=auth.currentUser;
    if(!user||user.uid!==pending.userId||!user.email||user.isAnonymous)throw new Error('A sessão administrativa mudou. Prepare uma nova cópia e tente novamente.');
    await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email,password));
    if(!await hasAdminAccess(user))throw new Error('Esta conta não possui autorização administrativa.');
    const current=await collectProtectedBulkDeleteSnapshot(pending.kind);
    if(!protectedBulkSnapshotUnchanged(pending.snapshot,current)){
      renderProtectedBulkBackup(current,{changed:true});
      status.textContent='A cópia foi atualizada porque os registros mudaram. Baixe a cópia nova antes de prosseguir.';
      return;
    }
    await getIdToken(user,true);
    let units=[];
    if(pending.kind==='messages')units=(pending.snapshot.messages||[]).map(item=>[item.ref]);
    else{
      const byUid=new Map();
      for(const item of pending.snapshot.customers||[])byUid.set(item.id,{uid:item.id,customer:item.ref,vip:null});
      for(const item of pending.snapshot.vipUsers||[]){const currentUser=byUid.get(item.id)||{uid:item.id,customer:null,vip:null};currentUser.vip=item.ref;byUid.set(item.id,currentUser);}
      units=[...byUid.values()].map(item=>[item.customer,item.vip].filter(Boolean));
    }
    const batchSize=4;let removed=0,total=units.length;
    for(let offset=0;offset<units.length;offset+=batchSize){
      const batch=writeBatch(db),chunk=units.slice(offset,offset+batchSize);
      chunk.flat().forEach(reference=>batch.delete(reference));
      await batch.commit();removed+=chunk.length;
      if(status)status.textContent=`Removendo registros: ${removed} de ${total}.`;
    }
    const remaining=await collectProtectedBulkDeleteSnapshot(pending.kind);
    if(protectedBulkDeleteCount(remaining)>0){
      renderProtectedBulkBackup(remaining,{changed:true});
      status.textContent='Novos registros chegaram durante a limpeza. Baixe uma nova cópia para continuar.';
      return;
    }
    if(pending.downloadUrl)URL.revokeObjectURL(pending.downloadUrl);
    pendingProtectedBulkDelete=null;closeModal();
    toast(pending.kind==='messages'?'Todos os contatos foram excluídos. Os limitadores foram preservados.':'Perfis e vínculos VIP foram redefinidos. As contas de login continuam ativas.');
  }catch(error){
    console.error('Falha na exclusão protegida:',error);
    if(status)status.textContent=`A operação parou. A cópia baixada permanece disponível. ${friendlyFirestoreError(error)}`;
    toast(error?.code==='auth/invalid-credential'||error?.code==='auth/wrong-password'?'A senha não confere. Nenhum outro registro foi apagado.':friendlyFirestoreError(error));
    button.disabled=false;button.textContent=pending.kind==='messages'?'EXCLUIR TODOS OS CONTATOS':'REDEFINIR PERFIS E VIPS';
  }
}

function openProtectedBulkDeleteDialog(kind) {
  if(!isAdmin||!auth.currentUser?.email||auth.currentUser.isAnonymous)return toast('Entre novamente na conta administrativa para continuar.');
  if(pendingProtectedBulkDelete?.downloadUrl)URL.revokeObjectURL(pendingProtectedBulkDelete.downloadUrl);
  const settings=bulkDeleteSettings(kind);
  pendingProtectedBulkDelete={kind,userId:auth.currentUser.uid};
  openModal(`<div class="section-kicker">ADMINISTRAÇÃO / LIMPEZA PROTEGIDA</div><h2 id="modalTitle">${htm(settings.title)}</h2><div class="site-reset-warning"><strong>Esta exclusão é permanente.</strong><p>${htm(settings.warning)}</p><p>Primeiro será criada uma cópia JSON. A exclusão exige baixar essa cópia, digitar a frase de confirmação e informar a senha administrativa. Se os dados mudarem durante a preparação, uma nova cópia será exigida.</p></div><div class="reset-preparation"><button id="prepareProtectedBulkDelete" class="mini-button primary" type="button">PREPARAR CÓPIA DE SEGURANÇA</button><div id="protectedBulkBackupPanel"></div></div><form id="protectedBulkDeleteForm" class="modal-form"><label>CONFIRME DIGITANDO ${htm(settings.phrase)}<input name="confirmation" autocomplete="off" required></label><label>SENHA DA CONTA ADMINISTRATIVA<input name="password" type="password" autocomplete="current-password" minlength="6" required></label><p id="protectedBulkDeleteProgress" class="fine-print" aria-live="polite">Nenhum registro será apagado antes da cópia, da confirmação e da senha.</p></form>`);
  $('#protectedBulkDeleteForm').onsubmit=event=>event.preventDefault();
  $('#prepareProtectedBulkDelete').onclick=()=>void prepareProtectedBulkDelete();
}

async function configureVipInvite() {
  const saved=await getDoc(doc(db,'settings','vip')).catch(()=>null);
  const old=saved?.exists()?saved.data().inviteUrl||'':'';
  const value=prompt('Cole o link de convite HTTPS do grupo fechado da GRAÇA. Ele só aparece para membros VIP ativos.',old);
  if(value===null)return;
  const inviteUrl=value.trim();
  if(inviteUrl&&!/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+$/.test(inviteUrl))return toast('Use um link válido https://chat.whatsapp.com/...');
  try{await setDoc(doc(db,'settings','vip'),{inviteUrl,updatedAt:serverTimestamp()});vipInviteUrl=inviteUrl;toast(inviteUrl?'Link VIP salvo com acesso restrito.':'Link VIP removido.');}
  catch(error){console.error(error);toast(friendlyFirestoreError(error));}
}

function manualVipEditor() {
  const candidates=customers.filter(customer=>customer.uid&&customer.email&&!vipUsers.some(member=>member.uid===customer.uid&&member.status==='active'));
  if(!candidates.length)return toast('É preciso haver uma conta cadastrada, ainda não ativa na VIP, para fazer a vinculação manual.');
  openModal(`<div class="section-kicker">COMUNIDADE / ADMIN</div><h2 id="modalTitle">CADASTRAR MEMBRO VIP.</h2><p>A associação é feita a uma conta existente e confirmada. O cadastro de cliente e os pedidos continuam preservados.</p><form id="manualVipForm" class="modal-form"><label>ESCOLHA A CONTA<select name="uid" required>${candidates.map(customer=>`<option value="${htm(customer.uid)}">${htm(customer.name)} · ${htm(customer.email)}</option>`).join('')}</select></label><button class="pill-button dark">ATIVAR MEMBRO VIP ↗</button></form>`);
  $('#manualVipForm').onsubmit=async event=>{event.preventDefault();const uid=String(new FormData(event.currentTarget).get('uid')),customer=candidates.find(item=>item.uid===uid);if(!customer)return;try{const reference=doc(db,'vipUsers',uid),existing=vipUsers.find(member=>member.uid===uid);if(existing)await updateDoc(reference,{status:'active',updatedAt:serverTimestamp()});else await setDoc(reference,{uid,name:String(customer.name||'').slice(0,120),email:customer.email,phone:String(customer.phone||'').slice(0,40),status:'active',createdAt:serverTimestamp(),updatedAt:serverTimestamp()});closeModal();toast('Acesso VIP ativado.');}catch(error){console.error(error);toast(friendlyFirestoreError(error));}};
}

async function updateVipMemberStatus(uid,status) {
  if(!['active','removed'].includes(status))return;
  const member=vipUsers.find(item=>item.uid===uid);if(!member)return;
  if(status==='removed'&&!confirm(`Remover ${member.name} da Comunidade VIP? A ficha do cliente e os pedidos serão preservados.`))return;
  try{await updateDoc(doc(db,'vipUsers',uid),{status,updatedAt:serverTimestamp()});toast(status==='active'?'Acesso VIP reativado.':'Acesso VIP removido.');}
  catch(error){console.error(error);toast(friendlyFirestoreError(error));}
}

async function saveCategory(name) {
  const value=String(name||'').trim().slice(0,80);if(!value)return;
  const id=value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/^-|-$/g,'').slice(0,80);
  if(id)await setDoc(doc(db,'categories',id),{name:value,active:true,updatedAt:serverTimestamp()},{merge:true});
}

async function configureCloudinaryUpload() {
  if(!isAdmin||!auth.currentUser?.emailVerified)return toast('Entre como administrador com o e-mail confirmado.');
  const existing=await getDoc(doc(db,'settings','cloudinaryUpload')).catch(()=>null);
  const old=existing?.exists()?String(existing.data().endpoint||''):'';
  openModal(`<div class="section-kicker">IMAGENS / CLOUDINARY</div><h2 id="modalTitle">UPLOAD PROTEGIDO DE FOTOS.</h2><p>O Worker <strong>${htm(CLOUDINARY_CONFIG.uploadWorkerName)}</strong> já está publicado e a URL oficial já está preenchida. Os envios só serão liberados depois que os três segredos Cloudinary forem configurados diretamente no painel do Cloudflare.</p><ol><li>Configure os segredos <strong>CLOUDINARY_CLOUD_NAME</strong>, <strong>CLOUDINARY_API_KEY</strong> e <strong>CLOUDINARY_API_SECRET</strong> no Worker.</li><li>Desative o preset antigo de upload unsigned no Cloudinary.</li><li>O site envia fotos somente depois que o Worker validar a sessão administrativa.</li></ol><form id="cloudinaryWorkerForm" class="modal-form"><label>URL HTTPS DO WORKER<input name="endpoint" type="url" required maxlength="512" placeholder="https://${htm(CLOUDINARY_CONFIG.uploadWorkerName)}.sua-conta.workers.dev/upload" value="${htm(old||CLOUDINARY_CONFIG.uploadWorkerEndpoint)}"></label><button class="pill-button dark">SALVAR CONFIGURAÇÃO ↗</button></form><p class="fine-print">O navegador envia o token Firebase somente ao Worker configurado. O Worker valida o administrador e assina a chamada ao Cloudinary. Segredos não ficam no site nem no Firestore.</p>`);
  $('#cloudinaryWorkerForm').onsubmit=async event=>{
    event.preventDefault();
    let endpoint;
    try{endpoint=normalizeCloudinaryWorkerEndpoint(new FormData(event.currentTarget).get('endpoint'));}
    catch(error){return toast(error.message);}
    const button=event.currentTarget.querySelector('button');if(button){button.disabled=true;button.textContent='SALVANDO…';}
    try{await setDoc(doc(db,'settings','cloudinaryUpload'),{endpoint,updatedAt:serverTimestamp()});cloudinaryWorkerEndpoint=endpoint;closeModal();toast('Worker Cloudinary salvo. Os envios agora exigem sessão administrativa verificada.');}
    catch(error){console.error(error);toast(friendlyFirestoreError(error));if(button){button.disabled=false;button.textContent='SALVAR CONFIGURAÇÃO ↗';}}
  };
}

// Product editor with a five-image gallery. Uploads require the signed,
// administrator-authenticated Cloudflare Worker.
productEditor = async function(id='') {
  const existing=products.find(item=>String(item.id)===String(id));
  const p=existing||{name:'',category:'',price:'',discount:0,stock:0,sizes:['Único'],color:'pink',mark:'GRAÇA',description:'',featured:false,active:true,imageUrl:'',imagePublicId:''};
  const initialSizes=Array.isArray(p.sizes)&&p.sizes.length?p.sizes:['Único'];
  const sizeStockDraft=p.stockBySize&&typeof p.stockBySize==='object'&&!Array.isArray(p.stockBySize)
    ? {...p.stockBySize}
    : {[initialSizes[0]]:Number(p.stock||0)};
  const savedCost=id?await getDoc(doc(db,'productCosts',String(id))).catch(()=>null):null;
  const privateCost=savedCost?.exists()?savedCost.data().cost:productCosts.get(String(id))?.cost;
  let gallery=galleryForProduct(p).map(image=>({imageUrl:image.imageUrl,imagePublicId:image.imagePublicId}));
  let externalUrls=[''];
  openModal(`<div class="section-kicker">CATÁLOGO / ${id?'EDITAR':'NOVO'}</div><h2 id="modalTitle">${id?'EDITAR PRODUTO':'CADASTRAR PRODUTO'}.</h2>${p.seededExample?'<p class="seed-review-note">Este é um exemplo: confirme nome, preço, estoque e variações antes de publicar.</p>':''}<form id="productForm" class="modal-form"><label>NOME<input name="name" maxlength="160" required value="${htm(p.name)}"></label><label>CATEGORIA<input name="category" maxlength="80" required value="${htm(p.category)}"></label><div class="modal-grid"><label>PREÇO<input name="price" type="number" min="0.01" max="100000" step=".01" required value="${htm(p.price)}"></label><label>CUSTO (OPCIONAL)<input name="cost" type="number" min="0" step=".01" value="${htm(privateCost??'')}"></label></div><label>DESCONTO (%)<input name="discount" type="number" min="0" max="99" value="${htm(p.discount||0)}"></label><label>TAMANHOS / VARIAÇÕES (SEPARADOS POR VÍRGULA)<input id="productSizes" name="sizes" required maxlength="400" value="${htm(initialSizes.join(', '))}"><small>Ex.: P, M, G, GG ou 36, 38, 40, 42.</small></label><fieldset class="inventory-by-size"><legend>QUANTIDADE DISPONÍVEL POR TAMANHO</legend><p class="fine-print">O estoque antigo, quando não tinha divisão por tamanho, foi associado à primeira variação. Ajuste as quantidades reais antes de publicar.</p><div id="sizeStockFields" class="size-stock-fields"></div><strong id="stockTotalSummary" class="stock-total-summary">ESTOQUE TOTAL: 0</strong></fieldset><label>DESCRIÇÃO<textarea name="description" maxlength="1200">${htm(p.description||'')}</textarea></label><label><input name="featured" type="checkbox" ${p.featured?'checked':''}> Exibir na curadoria em destaque</label><label><input name="active" type="checkbox" ${p.active!==false?'checked':''}> Publicado no catálogo</label><section class="product-gallery-editor"><h3>FOTOS DO PRODUTO · ${gallery.length}/5</h3><div id="productGalleryPreview" class="product-gallery-thumbnails"></div><label>ENVIAR ATÉ 5 ARQUIVOS (JPEG, PNG OU WEBP)<input id="photoFiles" type="file" accept="image/jpeg,image/png,image/webp" multiple></label><button id="uploadProductFiles" class="mini-button" type="button">ENVIAR FOTOS SELECIONADAS</button><div id="externalImageUrlFields"></div><button id="addExternalImageUrl" class="mini-button" type="button">+ ADICIONAR URL DE IMAGEM</button><button id="importExternalImages" class="mini-button" type="button">IMPORTAR URLs PELO CLOUDINARY</button><p class="fine-print">Você pode manter até 5 imagens. Links externos são re-hospedados no Cloudinary; somente a URL segura devolvida pelo Worker será salva. Os envios aceitam JPEG, PNG ou WebP, até 5 MB, e ficam na pasta graca/products.</p></section><button class="pill-button dark" id="saveProduct">SALVAR PRODUTO</button></form>`);
  const fileInput=$('#photoFiles'), uploadButton=$('#uploadProductFiles'), saveButton=$('#saveProduct');
  const sizeInput=$('#productSizes');
  const parsedSizes=()=>[...new Set(String(sizeInput?.value||'').split(',').map(value=>value.trim()).filter(Boolean))];
  const updateSizeStockFields=()=>{
    const sizes=parsedSizes(),box=$('#sizeStockFields');if(!box)return;
    if(!sizes.length||sizes.length>20){box.innerHTML='<p class="stock-sold-out">Informe de 1 a 20 tamanhos separados por vírgula.</p>';$('#stockTotalSummary').textContent='ESTOQUE TOTAL: —';return;}
    box.innerHTML=sizes.map(size=>`<label class="size-stock-field">TAMANHO ${htm(size)}<input type="number" inputmode="numeric" min="0" max="100000" step="1" data-stock-size="${htm(size)}" value="${htm(sizeStockDraft[size]??0)}" required></label>`).join('');
    $$('[data-stock-size]').forEach(input=>input.oninput=()=>{sizeStockDraft[input.dataset.stockSize]=input.value;updateStockTotal();});
    updateStockTotal();
  };
  const updateStockTotal=()=>{const total=parsedSizes().reduce((sum,size)=>sum+(Number(sizeStockDraft[size])||0),0);const summary=$('#stockTotalSummary');if(summary)summary.textContent=`ESTOQUE TOTAL: ${total} UNIDADE(S)`;};
  sizeInput.oninput=updateSizeStockFields;
  updateSizeStockFields();
  const renderGallery=()=>{
    const box=$('#productGalleryPreview');if(!box)return;
    box.innerHTML=gallery.length?gallery.map((image,index)=>`<figure class="product-gallery-thumb"><img src="${htm(cloudinaryDeliveryUrl(image.imageUrl,220))}" alt="Foto ${index+1} do produto"><button type="button" class="mini-button danger" data-remove-gallery-image="${index}" aria-label="Remover foto ${index+1}">REMOVER</button>${index===0?'<figcaption>FOTO PRINCIPAL</figcaption>':''}</figure>`).join(''):'<div class="empty-state">ADICIONE AO MENOS UMA FOTO DO CLOUDINARY.</div>';
    $('#productGalleryPreview h3')?.remove();
    $$('[data-remove-gallery-image]').forEach(button=>button.onclick=()=>{gallery.splice(Number(button.dataset.removeGalleryImage),1);renderGallery();renderUrlFields();});
  };
  const renderUrlFields=()=>{
    const box=$('#externalImageUrlFields');if(!box)return;
    box.innerHTML=externalUrls.map((value,index)=>`<label>URL HTTPS DA IMAGEM ${index+1}<div class="admin-actions"><input type="url" data-external-image-url="${index}" value="${htm(value)}" maxlength="2048" placeholder="https://site.com/imagem.jpg"><button class="mini-button danger" type="button" data-remove-external-url="${index}">REMOVER</button></div></label>`).join('');
    $$('[data-external-image-url]').forEach(input=>input.oninput=()=>{externalUrls[Number(input.dataset.externalImageUrl)]=input.value;});
    $$('[data-remove-external-url]').forEach(button=>button.onclick=()=>{externalUrls.splice(Number(button.dataset.removeExternalUrl),1);renderUrlFields();});
  };
  renderGallery();renderUrlFields();
  $('#addExternalImageUrl').onclick=()=>{if(gallery.length+externalUrls.filter(value=>value.trim()).length>=5)return toast('A galeria aceita até 5 imagens.');externalUrls.push('');renderUrlFields();};
  fileInput.onchange=()=>{
    const files=[...(fileInput.files||[])];
    if(files.length>5||gallery.length+files.length>5){fileInput.value='';return toast(`Selecione até ${Math.max(0,5-gallery.length)} foto(s) para esta galeria.`);}
    const invalid=files.some(file=>!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size<1||file.size>5*1024*1024);
    if(invalid){fileInput.value='';return toast('Use arquivos JPEG, PNG ou WebP de até 5 MB cada.');}
  };
  uploadButton.onclick=async()=>{
    const files=[...(fileInput.files||[])];if(!files.length)return toast('Escolha uma ou mais fotos primeiro.');
    if(gallery.length+files.length>5)return toast(`A galeria aceita mais ${Math.max(0,5-gallery.length)} foto(s).`);
    uploadButton.disabled=true;uploadButton.textContent='ENVIANDO…';let uploadedCount=0;
    try{
      for(const file of files){const uploaded=await uploadProductPhoto(file);gallery.push(uploaded);uploadedCount++;renderGallery();}
      fileInput.value='';toast(`${uploadedCount} foto(s) enviada(s) ao Cloudinary. Salve o produto para gravar a galeria.`);
    }catch(error){console.error(error);toast(`${uploadedCount?`${uploadedCount} foto(s) enviada(s). `:''}${error.message||'Falha no envio.'}`);}
    finally{uploadButton.disabled=false;uploadButton.textContent='ENVIAR FOTOS SELECIONADAS';}
  };
  $('#importExternalImages').onclick=async()=>{
    const urls=externalUrls.map(value=>value.trim()).filter(Boolean);if(!urls.length)return toast('Adicione ao menos uma URL de imagem.');
    if(gallery.length+urls.length>5)return toast(`A galeria aceita mais ${Math.max(0,5-gallery.length)} imagem(ns).`);
    const button=$('#importExternalImages');button.disabled=true;button.textContent='IMPORTANDO…';let uploadedCount=0;
    try{
      for(const url of urls){const uploaded=await uploadProductPhoto(url);gallery.push(uploaded);uploadedCount++;renderGallery();}
      externalUrls=[''];renderUrlFields();toast(`${uploadedCount} imagem(ns) importada(s) ao Cloudinary. Salve o produto para gravar a galeria.`);
    }catch(error){console.error(error);toast(`${uploadedCount?`${uploadedCount} imagem(ns) importada(s). `:''}${error.message||'Falha na importação.'}`);}
    finally{button.disabled=false;button.textContent='IMPORTAR URLs PELO CLOUDINARY';}
  };
  $('#productForm').onsubmit=async event=>{
    event.preventDefault();const form=new FormData(event.currentTarget),name=String(form.get('name')).trim(),category=String(form.get('category')).trim(),price=Number(form.get('price')),sizes=parsedSizes();
    const stockInputs=$$('[data-stock-size]');
    for(const input of stockInputs)sizeStockDraft[input.dataset.stockSize]=input.value;
    const stockBySize=Object.fromEntries(sizes.map(size=>[size,Number(sizeStockDraft[size])]));
    const stock=Object.values(stockBySize).reduce((sum,value)=>sum+value,0);
    const discount=Number(form.get('discount')||0),costRaw=form.get('cost'),costValue=costRaw===''?null:Number(costRaw);
    if(!name||name.length>160||!category||category.length>80||!Number.isFinite(price)||price<=0||price>100000||!Number.isInteger(stock)||stock<0||stock>100000||sizes.length<1||sizes.length>20||sizes.some(size=>size.length>40)||new Set(sizes).size!==sizes.length||Object.values(stockBySize).some(value=>!Number.isInteger(value)||value<0||value>100000)||!Number.isInteger(discount)||discount<0||discount>99||(costValue!==null&&(!Number.isFinite(costValue)||costValue<0||costValue>100000)))return toast('Confira nome, categoria, preço, custo, desconto, estoque e variações.');
    if(fileInput.files?.length||externalUrls.some(value=>value.trim()))return toast('Envie as fotos selecionadas e importe cada URL antes de salvar.');
    if(!gallery.length||gallery.length>5||gallery.some(image=>!isCloudinaryUrl(image.imageUrl)||!isCloudinaryPublicId(image.imagePublicId)))return toast('Envie pelo menos uma foto válida ao Cloudinary antes de salvar.');
    saveButton.disabled=true;saveButton.textContent='SALVANDO…';
    try{
      const ref=id?doc(db,'products',id):doc(collection(db,'products'));
      const mainImage=gallery[0];
      const product={name,category,price,discount,stock,stockBySize,sizes,description:String(form.get('description')||'').trim(),featured:form.get('featured')==='on',active:form.get('active')==='on',imageUrl:mainImage.imageUrl,imagePublicId:mainImage.imagePublicId,imageGallery:gallery.map(image=>({imageUrl:image.imageUrl,imagePublicId:image.imagePublicId})),color:p.color||'pink',mark:p.mark||'GRAÇA',updatedAt:serverTimestamp()};
      await runTransaction(db,async transaction=>{
        transaction.set(ref,{...product,cost:deleteField()},{merge:true});
        transaction.set(doc(db,'productCosts',ref.id),{cost:costValue,updatedAt:serverTimestamp()},{merge:true});
      });
      await saveCategory(category);closeModal();toast('Produto salvo. As fotos e o custo privado foram registrados em coleções separadas.');
    }catch(error){console.error(error);toast(friendlyFirestoreError(error));saveButton.disabled=false;saveButton.textContent='SALVAR PRODUTO';}
  };
};

function offerEditor(kind) {
  const coupon = kind === 'coupon';
  const title = coupon ? 'NOVO CUPOM' : 'NOVA CAMPANHA';
  const eyebrow = coupon ? 'BENEFÍCIO / CÓDIGO PROMOCIONAL' : 'COMUNIDADE / CAMPANHA';
  openModal(`<div class="offer-editor">
    <header class="offer-editor-banner ${coupon?'coupon':'campaign'}">
      <span class="section-kicker">GRAÇA / ${htm(eyebrow)}</span><span class="offer-editor-index">01 — 02</span>
      <h2 id="modalTitle">${title}.</h2><p>${coupon?'Defina um código simples e o percentual de desconto.':'Conte a ideia da campanha e suas condições de participação.'}</p>
    </header>
    <div class="offer-editor-layout">
      <form id="offerEditorForm" class="modal-form offer-editor-form">
        ${coupon?`<label>CÓDIGO DO CUPOM<input name="code" maxlength="30" pattern="[A-Za-z0-9_-]{3,30}" autocomplete="off" placeholder="Ex.: GRACA10" required><small>Use de 3 a 30 letras, números, hífen ou sublinhado.</small></label>
          <label>DESCONTO (%)<input name="value" type="number" min="1" max="99" step="1" value="10" required></label>
          <label>QUANTIDADE MÁXIMA DE USOS (OPCIONAL)<input name="maxUses" type="number" min="1" max="1000000" step="1" placeholder="Sem limite"><small>O sistema conta reservas em andamento e vendas finalizadas.</small></label>`:
          `<label>TÍTULO DA CAMPANHA<input name="title" maxlength="120" placeholder="Ex.: Semana da Comunidade" required></label>
          <label>DESCRIÇÃO E CONDIÇÕES<textarea name="description" rows="5" maxlength="500" placeholder="Explique o período, as peças e as condições da campanha." required></textarea><small>Até 500 caracteres.</small></label>`}
        <label>VISIBILIDADE<select name="status">${coupon?'<option value="published">Publicar agora para clientes VIP</option><option value="draft">Salvar como rascunho</option>':'<option value="draft">Salvar como rascunho</option><option value="published">Publicar agora para clientes VIP</option>'}</select></label>
        <button class="pill-button dark" id="saveOffer">SALVAR ${coupon?'CUPOM':'CAMPANHA'} ↗</button>
      </form>
      <aside class="offer-preview-panel" aria-live="polite"><span class="section-kicker">PRÉVIA PARA CLIENTES VIP</span>
        <article class="vip-offer offer-preview-card"><span class="offer-preview-kind">${coupon?'CUPOM':'CAMPANHA'}</span>
          <h3 id="offerPreviewTitle">${coupon?'SEU CÓDIGO':'Nome da campanha'}</h3>
          <p id="offerPreviewDescription">${coupon?'10% de desconto. Confira as condições com a equipe.':'A descrição e as condições aparecem aqui.'}</p>
          ${coupon?'<strong id="offerPreviewCode" class="offer-code">GRACA10</strong>':''}
          <span id="offerPreviewStatus" class="offer-preview-status">RASCUNHO</span>
        </article>
        <p class="fine-print">Somente itens publicados aparecem na área VIP. Você pode alterar a visibilidade depois.</p>
      </aside>
    </div>
  </div>`);
  const form=$('#offerEditorForm'), code=form.elements.code, value=form.elements.value, campaignTitle=form.elements.title, description=form.elements.description;
  const refresh=()=>{
    if(coupon){
      const normalized=String(code.value||'').toUpperCase();
      $('#offerPreviewTitle').textContent=normalized||'SEU CÓDIGO';
      $('#offerPreviewCode').textContent=normalized||'GRACA10';
      $('#offerPreviewDescription').textContent=`${Number(value.value)||10}% de desconto. Confira as condições com a equipe.`;
    } else {
      $('#offerPreviewTitle').textContent=String(campaignTitle.value||'').trim()||'Nome da campanha';
      $('#offerPreviewDescription').textContent=String(description.value||'').trim()||'A descrição e as condições aparecem aqui.';
    }
    $('#offerPreviewStatus').textContent=form.elements.status.value==='published'?'PUBLICADO':'RASCUNHO';
  };
  form.addEventListener('input',refresh);
  form.elements.status.addEventListener('change',refresh);
  if(coupon)code.addEventListener('input',()=>{code.value=code.value.toUpperCase().replace(/[^A-Z0-9_-]/g,'');refresh();});
  form.onsubmit=async event=>{
    event.preventDefault();
    const save=$('#saveOffer'), status=form.elements.status.value;
    save.disabled=true;save.textContent='SALVANDO…';
    try{
      if(coupon){
        const normalized=normalizeCouponCode(code.value), percentage=Number(value.value),maxUsesRaw=String(form.elements.maxUses?.value||'').trim(),maxUses=maxUsesRaw?Number(maxUsesRaw):null;
        if(!/^[A-Z0-9_-]{3,30}$/.test(normalized)||!Number.isInteger(percentage)||percentage<1||percentage>99)throw new Error('Confira o código e o desconto de 1 a 99%.');
        if(maxUses!==null&&(!Number.isInteger(maxUses)||maxUses<1||maxUses>1000000))throw new Error('A quantidade máxima deve ser um número inteiro entre 1 e 1.000.000.');
        const reference=doc(db,'coupons',normalized);
        if((await getDoc(reference)).exists())throw new Error('Já existe um cupom com esse código. Escolha outro.');
        const couponData={code:normalized,value:percentage,status,uses:0,reservedUses:0,createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
        if(maxUses!==null)couponData.maxUses=maxUses;
        await setDoc(reference,couponData);
      } else {
        const campaignName=String(campaignTitle.value||'').trim(), campaignDescription=String(description.value||'').trim();
        if(!campaignName||campaignName.length>120||campaignDescription.length<1||campaignDescription.length>500)throw new Error('Preencha o título e a descrição (até 500 caracteres).');
        const reference=doc(collection(db,'campaigns'));
        await setDoc(reference,{title:campaignName,description:campaignDescription,status,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
      }
      closeModal();toast(status==='published'?`${coupon?'Cupom':'Campanha'} publicada para clientes VIP.`:`${coupon?'Cupom':'Campanha'} salva como rascunho. Publique no painel antes de usar no carrinho.`);if(adminTab==='discounts')renderAdminContent();
    }catch(error){console.error('Falha ao salvar benefício:',error);toast(friendlyFirestoreError(error));save.disabled=false;save.textContent=`SALVAR ${coupon?'CUPOM':'CAMPANHA'} ↗`;}
  };
  refresh();
}

function renderAdminBenefits() {
  $('#adminContent').innerHTML='<div class="section-kicker">COMUNIDADE / PUBLICAÇÕES</div><h2>BENEFÍCIOS VIP</h2><p>Crie benefícios com uma prévia antes de salvar. Só itens publicados aparecem para membros com e-mail confirmado.</p><div class="admin-toolbar"><button id="newVipCoupon" class="mini-button primary">+ NOVO CUPOM</button><button id="newVipCampaign" class="mini-button">+ NOVA CAMPANHA</button></div><section class="offer-list-panel"><h3>CUPONS</h3><div id="adminCoupons" class="empty-state">CARREGANDO…</div></section><section class="offer-list-panel"><h3>CAMPANHAS</h3><div id="adminCampaigns" class="empty-state">CARREGANDO…</div></section>';
  const renderLists=(coupons,campaigns)=>{
    if(!$('#adminCoupons'))return;
    $('#adminCoupons').innerHTML=coupons.length?table(['CÓDIGO','DESCONTO','USOS / LIMITE','STATUS','AÇÕES'],coupons.map(c=>[htm(c.code),`${Number(c.value||0)}%`,couponUsageLabel(c),c.status==='published'?'PUBLICADO':'RASCUNHO',`<div class="admin-actions"><button class="mini-button" data-toggle-coupon="${htm(c.id)}">${c.status==='published'?'DESPUBLICAR':'PUBLICAR'}</button><button class="mini-button danger" data-delete-offer="coupons:${htm(c.id)}">EXCLUIR</button></div>`])):'<div class="empty-state">NENHUM CUPOM CADASTRADO.</div>';
    $('#adminCampaigns').innerHTML=campaigns.length?table(['CAMPANHA','DESCRIÇÃO','STATUS','AÇÕES'],campaigns.map(c=>[htm(c.title),htm(c.description),c.status==='published'?'PUBLICADA':'RASCUNHO',`<div class="admin-actions"><button class="mini-button" data-toggle-campaign="${htm(c.id)}">${c.status==='published'?'DESPUBLICAR':'PUBLICAR'}</button><button class="mini-button danger" data-delete-offer="campaigns:${htm(c.id)}">EXCLUIR</button></div>`])):'<div class="empty-state">NENHUMA CAMPANHA CADASTRADA.</div>';
    $$('[data-toggle-coupon]').forEach(button=>button.onclick=()=>toggleOffer('coupons',button.dataset.toggleCoupon,coupons));
    $$('[data-toggle-campaign]').forEach(button=>button.onclick=()=>toggleOffer('campaigns',button.dataset.toggleCampaign,campaigns));
    $$('[data-delete-offer]').forEach(button=>button.onclick=()=>{const [collectionName,id]=button.dataset.deleteOffer.split(':');void deleteOffer(collectionName,id);});
  };
  $('#newVipCoupon').onclick=()=>offerEditor('coupon');
  $('#newVipCampaign').onclick=()=>offerEditor('campaign');
  renderLists(adminCouponCache,adminCampaignCache);
  if(benefitUnsubscribers.length)return;
  benefitUnsubscribers=[
    onSnapshot(query(collection(db,'coupons'),limit(100)),snapshot=>{adminCouponCache=snapshot.docs.map(d=>({id:d.id,...d.data()}));renderLists(adminCouponCache,adminCampaignCache);},error=>{console.error(error);if($('#adminCoupons'))$('#adminCoupons').textContent='Não foi possível carregar os cupons.';}),
    onSnapshot(query(collection(db,'campaigns'),limit(100)),snapshot=>{adminCampaignCache=snapshot.docs.map(d=>({id:d.id,...d.data()}));renderLists(adminCouponCache,adminCampaignCache);},error=>{console.error(error);if($('#adminCampaigns'))$('#adminCampaigns').textContent='Não foi possível carregar as campanhas.';})
  ];
}

function stopBenefitsSubscriptions() {
  benefitUnsubscribers.forEach(unsubscribe=>unsubscribe());
  benefitUnsubscribers=[];
  adminCouponCache=[];
  adminCampaignCache=[];
}

async function deleteOffer(collectionName,id) {
  if(!['coupons','campaigns'].includes(collectionName)||!confirm('Excluir este benefício do Firestore?'))return;
  try{await deleteDoc(doc(db,collectionName,id));toast('Benefício excluído; a lista foi atualizada.');}
  catch(error){console.error(error);toast(friendlyFirestoreError(error));}
}

async function toggleOffer(collectionName,id,items) {
  const offer=items.find(item=>item.id===id);if(!offer)return;
  try{await updateDoc(doc(db,collectionName,id),{status:offer.status==='published'?'draft':'published',updatedAt:serverTimestamp()});renderAdminContent();}
  catch(error){console.error(error);toast(friendlyFirestoreError(error));}
}

function renderAdminOverview(el) {
  const pending=orders.filter(order=>order.status==='Aguardando confirmação').length;
  const inProgress=orders.filter(order=>['Reserva confirmada','Em preparação','Disponível para retirada','Em rota de entrega','Entregue'].includes(order.status)).length;
  const recent=orders.filter(isVisibleAfterFinanceReset).slice(0,8);
  const pushConfigured=isAdminPushConfigured();
  el.innerHTML=`<div class="section-kicker">GRAÇA / PAINEL</div><h2>VISÃO GERAL</h2><p>Atalhos e indicadores da operação diária.</p><div class="admin-cards"><div class="metric"><span>PRODUTOS PUBLICADOS</span><strong>${activeProducts().length}</strong></div><div class="metric"><span>AGUARDANDO CONFIRMAÇÃO</span><strong>${pending}</strong></div><div class="metric"><span>EM ATENDIMENTO</span><strong>${inProgress}</strong></div><div class="metric"><span>CONTAS VIP</span><strong>${customers.length}</strong></div></div><div class="admin-toolbar"><div class="admin-shortcuts"><button class="mini-button primary" data-admin-shortcut="orders">ABRIR PEDIDOS</button><button class="mini-button" data-admin-shortcut="products">GERENCIAR PRODUTOS</button><button class="mini-button" data-admin-shortcut="analytics">ABRIR FINANCEIRO</button></div><button class="mini-button" id="enableAdminAlerts">${pushConfigured?'ATIVAR AVISOS EM SEGUNDO PLANO':'CONFIGURAR AVISOS EM SEGUNDO PLANO'}</button></div><h3>ÚLTIMAS SOLICITAÇÕES</h3>${recent.length?table(['CÓDIGO','CLIENTE','DATA','VALOR ESTIMADO','STATUS'],recent.map(order=>[htm(order.confirmationCode||order.id),htm(order.customerName),safeDate(order.createdAt).toLocaleDateString('pt-BR'),money(displayTotal(order)),htm(order.status)])):'<div class="empty-state">AS NOVAS SOLICITAÇÕES APARECERÃO AQUI EM TEMPO REAL.</div>'}<p class="fine-print">${pushConfigured?'Com o serviço conectado e este dispositivo inscrito, os avisos podem chegar mesmo com o painel fechado.':'PENDENTE: avisos com o painel fechado ainda exigem conectar o OneSignal e publicar o serviço externo. Até essa configuração, os pedidos aparecem em tempo real quando o painel está aberto.'} O WhatsApp continua exigindo o envio da mensagem.</p>`;
  $$('[data-admin-shortcut]').forEach(button=>button.onclick=()=>{adminTab=button.dataset.adminShortcut;renderAdmin();});
  const alertButton=$('#enableAdminAlerts');
  if(pushConfigured&&!isAdminPushOrigin()){
    alertButton.textContent='ABRIR PAINEL PARA ATIVAR AVISOS';
    alertButton.onclick=()=>window.location.assign(adminPushActivationUrl());
    const notice=document.createElement('p');
    notice.className='fine-print';
    notice.textContent=`Os avisos são ativados em ${new URL(adminPushActivationUrl()).hostname}. Abra esse painel e entre na conta administrativa para inscrever este dispositivo.`;
    alertButton.closest('.admin-toolbar').after(notice);
    return;
  }
  const pushStatus=document.createElement('p');
  pushStatus.className='fine-print';
  pushStatus.setAttribute('role','status');
  alertButton.closest('.admin-toolbar').after(pushStatus);
  if(pushConfigured){
    alertButton.disabled=true;
    alertButton.textContent='PREPARANDO AVISOS…';
    pushStatus.textContent='Preparando notificações neste aparelho. Aguarde o botão ficar disponível.';
    void prepareAdminPush().then(()=>{
      if(!alertButton.isConnected)return;
      alertButton.disabled=false;
      alertButton.textContent='ATIVAR AVISOS EM SEGUNDO PLANO';
      pushStatus.textContent='Toque em ativar e permita as notificações quando o navegador perguntar.';
    }).catch(error=>{
      console.warn('Não foi possível preparar os avisos em segundo plano:',error);
      if(!alertButton.isConnected)return;
      alertButton.disabled=false;
      pushStatus.textContent=error.message||'Não foi possível preparar os avisos neste aparelho.';
      alertButton.textContent=error.requiresReload?'RECARREGAR PARA ATIVAR AVISOS':'TENTAR ATIVAR AVISOS';
      if(error.requiresReload)alertButton.onclick=()=>window.location.reload();
    });
  }
  alertButton.onclick=async()=>{
    const button=$('#enableAdminAlerts'),user=auth.currentUser;
    if(!isAdminPushConfigured())return toast('Ainda falta conectar o OneSignal e publicar o serviço externo. Consulte o guia no README do projeto.');
    if(!user||!isAdmin)return toast('Entre na conta administrativa antes de ativar avisos.');
    button.disabled=true;button.textContent='ATIVANDO AVISOS…';
    pushStatus.textContent='Permita as notificações e aguarde a confirmação da inscrição deste aparelho.';
    let enabled=false;
    try{await enableAdminPush(user);enabled=true;pushStatus.textContent='Inscrição confirmada. Este aparelho está registrado para receber avisos de novas reservas.';toast('Este dispositivo foi inscrito para receber avisos de novas reservas.');}
    catch(error){console.warn('Não foi possível ativar avisos em segundo plano:',error);pushStatus.textContent=error.message||'Não foi possível ativar os avisos. Confira a configuração do OneSignal.';toast(pushStatus.textContent);}
    finally{button.disabled=false;button.textContent=enabled?'AVISOS ATIVOS NESTE DISPOSITIVO':isAdminPushConfigured()?'ATIVAR AVISOS EM SEGUNDO PLANO':'CONFIGURAR AVISOS EM SEGUNDO PLANO';}
  };
}

function renderFinanceBars(title,entries,totalCents) {
  const rows=entries.length?entries.map(([label,data])=>{
    const value=Number(data.revenueCents)||0,width=totalCents>0?Math.max(2,Math.min(100,value/totalCents*100)):0;
    return `<div class="finance-bar-row"><div><span>${htm(label)}</span><strong>${money(value/100)} <small>· ${Number(data.count||0)} venda(s)</small></strong></div><i class="finance-bar-track"><b style="width:${width.toFixed(2)}%"></b></i></div>`;
  }).join(''):'<div class="empty-state">SEM VENDAS NO PERÍODO.</div>';
  return `<section class="finance-panel"><h3>${htm(title)}</h3>${rows}</section>`;
}

function getFinanceSales() {
  if(analyticsFrom&&analyticsTo&&analyticsFrom>analyticsTo)return [];
  const from=analyticsFrom?new Date(`${analyticsFrom}T00:00:00`):null;
  const to=analyticsTo?new Date(`${analyticsTo}T23:59:59.999`):null;
  return orders.filter(order=>{
    if(order.status!=='Concluído'||!order.closedAt)return false;
    const closed=safeDate(order.closedAt);
    if(financeBaselineAt&&closed<financeBaselineAt)return false;
    return (!from||closed>=from)&&(!to||closed<=to);
  });
}

function isVisibleAfterFinanceReset(order) {
  if(!financeBaselineAt)return true;
  const created=safeDate(order.createdAt);
  const archivedStatus=['Concluído','Cancelado'].includes(order.status);
  return !archivedStatus||created>=financeBaselineAt;
}

const siteResetCollections=['products','productCosts','categories','orders','coupons','campaigns','messages','comments','vipUsers','reservationLimits','reservationSessionLimits','messageLimits','messageSessionLimits','commentLimits','settings'];

async function collectSiteResetSnapshot() {
  const snapshots=await Promise.all(siteResetCollections.map(name=>getDocs(collection(db,name))));
  return Object.fromEntries(siteResetCollections.map((name,index)=>[name,snapshots[index].docs]));
}

function siteResetDocumentCount(snapshot) {
  return Object.values(snapshot).reduce((sum,documents)=>sum+documents.length,0);
}

function siteResetSnapshotUnchanged(previous,current) {
  return siteResetCollections.every(name=>{
    const before=previous?.[name]||[],after=current?.[name]||[];
    if(before.length!==after.length)return false;
    const currentById=new Map(after.map(item=>[item.id,JSON.stringify(serializeResetValue(item.data()))]));
    return before.every(item=>currentById.get(item.id)===JSON.stringify(serializeResetValue(item.data())));
  });
}

function serializeResetValue(value) {
  if(value&&typeof value.toDate==='function')return {$type:'timestamp',value:value.toDate().toISOString()};
  if(value instanceof Date)return value.toISOString();
  if(Array.isArray(value))return value.map(serializeResetValue);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,serializeResetValue(item)]));
  return value;
}

function makeSiteResetBackup(snapshot) {
  const payload={
    project:'GRAÇA | Gente, Moda e Comunidade',
    exportedAt:new Date().toISOString(),
    notice:'Cópia de segurança criada antes da redefinição. Os cadastros de clientes e os documentos de administradores não fazem parte da exclusão.',
    preservedCollections:['customers','admins'],
    collections:Object.fromEntries(siteResetCollections.map(name=>[name,(snapshot[name]||[]).map(document=>({id:document.id,data:serializeResetValue(document.data())}))]))
  };
  return new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'});
}

function renderSiteResetBackupReady(snapshot,{changed=false}={}) {
  if(pendingSiteReset?.downloadUrl)URL.revokeObjectURL(pendingSiteReset.downloadUrl);
  const blob=makeSiteResetBackup(snapshot),downloadUrl=URL.createObjectURL(blob),filename=`graca-backup-antes-da-redefinicao-${new Date().toISOString().replace(/[:.]/g,'-')}.json`;
  pendingSiteReset={snapshot,downloadUrl,filename,backupDownloaded:false,userId:auth.currentUser?.uid||''};
  const total=siteResetDocumentCount(snapshot),counts=siteResetCollections.map(name=>`${name}: ${(snapshot[name]||[]).length}`).filter(line=>!line.endsWith(': 0')).join(' · ')||'Nenhum registro encontrado nas coleções que serão limpas.';
  $('#siteResetBackupPanel').innerHTML=`<div class="reset-backup-ready"><strong>${changed?'Os dados mudaram após a cópia anterior.':'Cópia de segurança pronta.'}</strong><p>${total} registro(s) serão removidos. Baixe a cópia mais recente antes de continuar.</p><p class="fine-print">${htm(counts)}</p><a class="mini-button primary" id="downloadSiteResetBackup" href="${downloadUrl}" download="${htm(filename)}">BAIXAR CÓPIA JSON</a><p id="siteResetBackupStatus" class="fine-print" aria-live="polite">Aguarde iniciar o download para liberar a etapa final.</p><button class="mini-button danger" id="deleteSiteData" type="button" disabled>APAGAR DADOS E REINICIAR SITE</button></div>`;
  $('#downloadSiteResetBackup').onclick=()=>{
    if(!pendingSiteReset)return;
    pendingSiteReset.backupDownloaded=true;
    $('#siteResetBackupStatus').textContent='Cópia preparada para download. Confira se o arquivo foi salvo antes de apagar os dados.';
    $('#deleteSiteData').disabled=false;
  };
  $('#deleteSiteData').onclick=()=>void executeSiteReset();
}

async function prepareSiteResetBackup() {
  const button=$('#prepareSiteReset'),panel=$('#siteResetBackupPanel');
  if(!isAdmin||!auth.currentUser||auth.currentUser.isAnonymous)return toast('Entre novamente na conta administrativa para redefinir o site.');
  button.disabled=true;button.textContent='PREPARANDO CÓPIA…';panel.innerHTML='<p class="fine-print">Carregando os registros que serão incluídos na cópia…</p>';
  try{
    if(!await hasAdminAccess(auth.currentUser))throw new Error('Esta conta não possui autorização administrativa.');
    const snapshot=await collectSiteResetSnapshot();
    renderSiteResetBackupReady(snapshot);
  }catch(error){console.error('Falha ao preparar a cópia de segurança:',error);panel.innerHTML=`<p class="stock-sold-out">Não foi possível preparar a cópia: ${htm(friendlyFirestoreError(error))}</p>`;}
  finally{button.disabled=false;button.textContent='PREPARAR CÓPIA DE SEGURANÇA';}
}

async function executeSiteReset() {
  const pending=pendingSiteReset,form=$('#siteResetForm'),button=$('#deleteSiteData');
  if(!pending||!pending.backupDownloaded||!form||!button)return toast('Baixe a cópia de segurança antes de continuar.');
  const values=new FormData(form),confirmation=String(values.get('confirmation')||'').trim(),password=String(values.get('password')||'');
  if(confirmation!=='REDEFINIR SITE')return toast('Digite exatamente REDEFINIR SITE para confirmar.');
  if(!password)return toast('Digite a senha da conta administrativa.');
  button.disabled=true;button.textContent='CONFERINDO E APAGANDO…';
  const status=$('#siteResetProgress');
  try{
    const user=auth.currentUser;
    if(!user||user.uid!==pending.userId||!user.email||user.isAnonymous)throw new Error('A sessão administrativa mudou. Entre novamente e prepare uma nova cópia.');
    await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email,password));
    if(!await hasAdminAccess(user))throw new Error('Esta conta não possui autorização administrativa.');
    const currentSnapshot=await collectSiteResetSnapshot();
    if(!siteResetSnapshotUnchanged(pending.snapshot,currentSnapshot)){
      renderSiteResetBackupReady(currentSnapshot,{changed:true});
      status.textContent='A cópia foi atualizada porque houve mudanças. Baixe o novo arquivo antes de prosseguir.';
      button.disabled=true;
      return;
    }
    await getIdToken(user,true);
    await setDoc(doc(db,'settings','siteReset'),{resetBy:user.uid,createdAt:serverTimestamp()});
    const documents=siteResetCollections.flatMap(name=>pending.snapshot[name]||[]),total=documents.length;
    let removed=0;
    // Keep each batch small so Firestore's per-request rules-access budget is
    // respected while every delete checks the short-lived reset marker.
    const resetBatchSize=4;
    for(let offset=0;offset<documents.length;offset+=resetBatchSize){
      const batch=writeBatch(db);
      documents.slice(offset,offset+resetBatchSize).forEach(document=>batch.delete(document.ref));
      await batch.commit();removed+=Math.min(resetBatchSize,documents.length-offset);
      if(status)status.textContent=`Removendo registros: ${removed} de ${total}.`;
    }
    const resetMarker=await getDoc(doc(db,'settings','siteReset'));
    if(resetMarker.exists())await deleteDoc(doc(db,'settings','siteReset'));
    const remainingSnapshot=await collectSiteResetSnapshot();
    if(siteResetDocumentCount(remainingSnapshot)>0){
      renderSiteResetBackupReady(remainingSnapshot,{changed:true});
      $('#siteResetProgress').textContent='Chegaram novos registros durante a redefinição. Baixe a cópia atualizada para limpar o restante.';
      toast('Apareceram registros novos durante a redefinição. Prepare a cópia atualizada e conclua novamente.');
      return;
    }
    for(const key of ['products','orders','messages','discounts','comments','vipUsers','campaigns','cart','cartCoupon','pendingReservation'])localStorage.removeItem(`graca_${key}`);
    if(pendingSiteReset?.downloadUrl)URL.revokeObjectURL(pendingSiteReset.downloadUrl);
    pendingSiteReset=null;
    closeModal();
    toast('Redefinição concluída. Os cadastros de clientes e o acesso administrativo foram preservados.');
    setTimeout(()=>window.location.reload(),1200);
  }catch(error){
    console.error('Falha ao redefinir os dados do site:',error);
    if(status)status.textContent=`A operação parou. A cópia baixada permanece disponível. ${friendlyFirestoreError(error)}`;
    toast(error?.code==='auth/invalid-credential'||error?.code==='auth/wrong-password'?'A senha não confere. Nenhum dado foi apagado.':friendlyFirestoreError(error));
    button.disabled=false;button.textContent='TENTAR APAGAR NOVAMENTE';
  }
}

function openSiteResetDialog() {
  if(!isAdmin||!auth.currentUser||auth.currentUser.isAnonymous)return toast('Entre novamente na conta administrativa para redefinir o site.');
  if(pendingSiteReset?.downloadUrl)URL.revokeObjectURL(pendingSiteReset.downloadUrl);
  pendingSiteReset=null;
  openModal(`<div class="section-kicker">ADMINISTRAÇÃO / RECOMEÇAR</div><h2 id="modalTitle">REDEFINIR O SITE.</h2><div class="site-reset-warning"><strong>Esta ação apaga dados de forma permanente.</strong><p>Pedidos e histórico financeiro, produtos, custos, categorias, cupons, campanhas, mensagens, comentários, membros VIP, configurações e limitadores de envio serão removidos depois que você baixar uma cópia JSON e confirmar com sua senha.</p><p><strong>Serão preservados:</strong> cadastros de clientes, contas no Firebase Authentication e administradores.</p><p><strong>Fotos:</strong> as imagens já enviadas ao Cloudinary não serão apagadas por esta ação.</p><p>Não há botão para desfazer. Guarde a cópia JSON em local seguro antes de prosseguir.</p></div><div class="reset-preparation"><button id="prepareSiteReset" class="mini-button primary" type="button">PREPARAR CÓPIA DE SEGURANÇA</button><div id="siteResetBackupPanel"></div></div><form id="siteResetForm" class="modal-form"><label>CONFIRME DIGITANDO REDEFINIR SITE<input name="confirmation" autocomplete="off" required></label><label>SENHA DA CONTA ADMINISTRATIVA<input name="password" type="password" autocomplete="current-password" minlength="6" required></label><p id="siteResetProgress" class="fine-print" aria-live="polite">A exclusão só será liberada após o download da cópia e a conferência da senha.</p></form>`);
  $('#siteResetForm').onsubmit=event=>event.preventDefault();
  $('#prepareSiteReset').onclick=()=>void prepareSiteResetBackup();
}

function openFinanceResetDialog() {
  const user=auth.currentUser;
  if(!isAdmin||!user?.email||user.isAnonymous)return toast('Entre novamente na conta administrativa para redefinir o financeiro.');
  openModal(`<div class="section-kicker">FINANCEIRO / NOVO CICLO</div><h2 id="modalTitle">REDEFINIR FINANCEIRO.</h2><p>Os relatórios começarão em zero a partir de agora. Pedidos concluídos ou cancelados anteriores serão arquivados desta visão do painel; as fichas originais continuarão guardadas no Firestore para consulta e auditoria.</p><form id="financeResetForm" class="modal-form"><label>CONTA ADMINISTRATIVA<input value="${htm(user.email)}" readonly></label><label>CONFIRME SUA SENHA<input name="password" type="password" autocomplete="current-password" minlength="6" required></label><button class="pill-button dark" id="confirmFinanceReset">CONFIRMAR NOVO INÍCIO ↗</button></form>`);
  const form=$('#financeResetForm');
  form.onsubmit=async event=>{
    event.preventDefault();
    const password=String(new FormData(form).get('password')||''),button=$('#confirmFinanceReset');
    if(!password)return toast('Digite a senha da conta administrativa.');
    button.disabled=true;button.textContent='CONFIRMANDO…';
    try{
      const activeUser=auth.currentUser;
      if(!activeUser||activeUser.uid!==user.uid||!activeUser.email)throw new Error('A sessão administrativa mudou. Entre novamente e tente de novo.');
      await reauthenticateWithCredential(activeUser,EmailAuthProvider.credential(activeUser.email,password));
      if(!await hasAdminAccess(activeUser))throw new Error('Esta conta não possui autorização administrativa.');
      await setDoc(doc(db,'settings','finance'),{baselineAt:serverTimestamp(),resetBy:activeUser.uid,updatedAt:serverTimestamp()});
      const saved=await getDoc(doc(db,'settings','finance'));
      financeBaselineAt=saved.exists()?safeDate(saved.data().baselineAt):new Date();closeModal();renderAdminContent();toast('Financeiro e histórico do painel reiniciados. Os registros antigos foram preservados.');
    }catch(error){console.error('Falha ao redefinir o marco financeiro:',error);toast(error?.code==='auth/invalid-credential'||error?.code==='auth/wrong-password'?'A senha não confere. Tente novamente.':friendlyFirestoreError(error));button.disabled=false;button.textContent='CONFIRMAR NOVO INÍCIO ↗';}
  };
}

function exportFinanceCsv(sales) {
  const quote=value=>{let text=String(value??'');if(/^[=+\-@\t\r]/.test(text))text=`'${text}`;return `"${text.replace(/"/g,'""')}"`;};
  const rows=[['Código','Data de encerramento','Cliente','Valor final (R$)','Canal de venda','Forma de pagamento','Parcelas','Valor por parcela (R$)','Parcela final (R$)']];
  for(const order of sales)rows.push([order.confirmationCode||order.id,safeDate(order.closedAt).toLocaleString('pt-BR'),order.customerName,(Number(order.saleTotalCents)/100).toFixed(2),order.salesChannel,order.paymentMethod,order.installmentCount,(Number(order.installmentValueCents)/100).toFixed(2),(Number(order.finalInstallmentValueCents)/100).toFixed(2)]);
  const blob=new Blob(['\uFEFF'+rows.map(row=>row.map(quote).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`relatorio-financeiro-${analyticsFrom||'inicio'}-${analyticsTo||'hoje'}.csv`;document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);
}

function renderFinanceAnalytics(el) {
  const sales=getFinanceSales(),totalCents=sales.reduce((sum,order)=>sum+Number(order.saleTotalCents||0),0),count=sales.length,average=count?totalCents/count:0;
  const payments=new Map(),channels=new Map(),itemsByProduct=new Map();
  const addGroup=(map,key,revenueCents)=>{const current=map.get(key)||{revenueCents:0,count:0};current.revenueCents+=revenueCents;current.count++;map.set(key,current);};
  for(const order of sales){
    const value=Number(order.saleTotalCents||0);addGroup(payments,order.paymentMethod||'Não informado',value);addGroup(channels,order.salesChannel||'Não informado',value);
    const items=order.items||[],base=items.reduce((sum,item)=>sum+Number(item.unitPriceCents||0)*Number(item.quantity||0),0);
    let remaining=value;
    items.forEach((item,index)=>{
      const quantity=Number(item.quantity||0),lineBase=Number(item.unitPriceCents||0)*quantity;
      const allocated=index===items.length-1?remaining:(base>0?Math.round(value*lineBase/base):Math.floor(value/Math.max(1,items.length)));
      remaining-=allocated;
      const key=String(item.productId||item.name||'Produto');
      const current=itemsByProduct.get(key)||{name:item.name||key,quantity:0,revenueCents:0,marginCents:0,costKnown:true};
      current.quantity+=quantity;current.revenueCents+=allocated;
      const product=products.find(candidate=>String(candidate.id)===key);
      const productCost=productCosts.get(key)?.cost;
      if(productCost!==null&&productCost!==undefined&&Number.isFinite(Number(productCost)))current.marginCents+=allocated-Math.round(Number(productCost)*100)*quantity;
      else current.costKnown=false;
      itemsByProduct.set(key,current);
    });
  }
  const paymentEntries=[...payments.entries()].sort((a,b)=>b[1].revenueCents-a[1].revenueCents),channelEntries=[...channels.entries()].sort((a,b)=>b[1].revenueCents-a[1].revenueCents);
  const topProducts=[...itemsByProduct.values()].sort((a,b)=>b.quantity-a.quantity).slice(0,10);
  const productRows=topProducts.map(product=>{const margin=product.costKnown?`${money(product.marginCents/100)}${product.revenueCents?` · ${((product.marginCents/product.revenueCents)*100).toFixed(1)}%`:''}`:'Cadastre o custo atual';return [htm(product.name),String(product.quantity),money(product.revenueCents/100),htm(margin)];});
  el.innerHTML=`<div class="section-kicker">GESTÃO / FINANCEIRO</div><h2>ANÁLISE FINANCEIRA</h2><p>Relatórios de vendas encerradas, valores finais e formas de pagamento.</p><div class="finance-filters"><label>DE <input id="financeFrom" type="date" value="${htm(analyticsFrom)}"></label><label>ATÉ <input id="financeTo" type="date" value="${htm(analyticsTo)}"></label><button id="exportFinanceCsv" class="mini-button primary">BAIXAR RELATÓRIO CSV</button><button id="financeReset" class="mini-button">REDEFINIR FINANCEIRO</button><button id="siteReset" class="mini-button danger">REDEFINIR SITE</button></div>${financeBaselineAt?`<p class="fine-print">Relatórios e pedidos encerrados exibidos desde ${financeBaselineAt.toLocaleString('pt-BR')}. Dados anteriores preservados.</p>`:''}<div class="admin-cards finance-summary"><div class="metric"><span>FATURAMENTO NO PERÍODO</span><strong>${money(totalCents/100)}</strong></div><div class="metric"><span>VENDAS ENCERRADAS</span><strong>${count}</strong></div><div class="metric"><span>TICKET MÉDIO</span><strong>${money(average/100)}</strong></div></div><div class="finance-charts">${renderFinanceBars('VENDAS POR FORMA DE PAGAMENTO',paymentEntries,totalCents)}${renderFinanceBars('VENDAS POR CANAL',channelEntries,totalCents)}</div><section class="finance-panel"><h3>PRODUTOS MAIS VENDIDOS E DESEMPENHO</h3>${productRows.length?table(['PRODUTO','UNIDADES','RECEITA ALOCADA','MARGEM ESTIMADA'],productRows):'<div class="empty-state">AS VENDAS ENCERRADAS MOSTRARÃO OS PRODUTOS AQUI.</div>'}<p class="fine-print">A margem usa o custo atual cadastrado no produto, não um custo histórico gravado no pedido. Atualize os custos para melhorar a estimativa.</p></section><section class="finance-panel"><h3>RELATÓRIO DETALHADO DE VENDAS</h3>${sales.length?table(['CÓDIGO','DATA','CLIENTE','VALOR','CANAL','PAGAMENTO'],sales.map(order=>[htm(order.confirmationCode||order.id),safeDate(order.closedAt).toLocaleDateString('pt-BR'),htm(order.customerName),money(Number(order.saleTotalCents)/100),htm(order.salesChannel),htm(order.paymentMethod)])):'<div class="empty-state">NENHUMA VENDA ENCERRADA NESTE PERÍODO.</div>'}</section><p class="fine-print">A tela soma até as 250 solicitações mais recentes carregadas no painel. Use o filtro de datas; o CSV contém as vendas encerradas carregadas nesse mesmo limite.</p>`;
  $('#financeFrom').onchange=event=>{analyticsFrom=event.target.value;renderFinanceAnalytics(el);};
  $('#financeTo').onchange=event=>{analyticsTo=event.target.value;renderFinanceAnalytics(el);};
  $('#exportFinanceCsv').onclick=()=>exportFinanceCsv(sales);
  $('#financeReset').onclick=openFinanceResetDialog;
  $('#siteReset').onclick=openSiteResetDialog;
}

renderComments = function() {
  const box=$('#customerComments');if(!box)return;
  const remote=firestoreComments.map(comment=>({name:comment.name,text:comment.text,date:comment.createdAt,source:'community'}));
  const legacy=comments.map(comment=>({name:comment.name,text:comment.text,date:comment.created||comment.createdAt,source:'browser'}));
  const entries=[...remote,...legacy].filter(item=>item.text).sort((a,b)=>safeDate(b.date)-safeDate(a.date)).slice(0,24);
  box.innerHTML=entries.length?entries.map(comment=>`<blockquote>${htm(comment.text)}<cite>${htm(comment.name||'COMUNIDADE GRAÇA')} · ${safeDate(comment.date).toLocaleDateString('pt-BR')}</cite></blockquote>`).join(''):'<p class="empty-state">SEJA A PRIMEIRA PESSOA A COMPARTILHAR SUA EXPERIÊNCIA.</p>';
};

async function deleteAdminComment(commentId) {
  if(!isAdmin||!commentId||!confirm('Excluir este comentário da comunidade?'))return;
  try{await deleteDoc(doc(db,'comments',commentId));toast('Comentário removido da comunidade.');}
  catch(error){console.error(error);toast(friendlyFirestoreError(error));}
}

function deleteLocalDemoComment(index) {
  if(!isAdmin||!Number.isInteger(index)||index<0||index>=comments.length||!confirm('Remover este comentário salvo somente neste navegador?'))return;
  comments.splice(index,1);saveAll();renderComments();renderAdminContent();toast('Comentário local removido.');
}

function renderAdminComments() {
  const el=$('#adminContent');if(!el)return;
  const shared=firestoreComments.map(comment=>`<article class="admin-comment-card"><div><span class="comment-source-label">COMUNIDADE · TEMPO REAL</span><p>${htm(comment.text)}</p><cite>${htm(comment.name||'Cliente')} · ${safeDate(comment.createdAt).toLocaleString('pt-BR')}</cite></div><button class="mini-button danger" data-delete-comment="${htm(comment.id)}">EXCLUIR</button></article>`).join('');
  const local=comments.map((comment,index)=>`<article class="admin-comment-card"><div><span class="comment-source-label">ESTE NAVEGADOR</span><p>${htm(comment.text)}</p><cite>${htm(comment.name||'Cliente')} · ${safeDate(comment.created||comment.createdAt).toLocaleString('pt-BR')}</cite></div><button class="mini-button danger" data-delete-local-comment="${index}">EXCLUIR</button></article>`).join('');
  el.innerHTML=`<div class="section-kicker">COMUNIDADE / MODERAÇÃO</div><h2>COMENTÁRIOS</h2><p>Comentários publicados no site atualizam aqui em tempo real. Você também pode remover os registros antigos que ficaram salvos apenas neste navegador.</p><section class="finance-panel"><h3>PUBLICADOS NO SITE · ${firestoreComments.length}</h3><div class="admin-comments">${shared||'<div class="empty-state">AINDA NÃO HÁ COMENTÁRIOS PUBLICADOS.</div>'}</div></section>${comments.length?`<section class="finance-panel"><h3>REGISTROS LOCAIS ANTIGOS · ${comments.length}</h3><p class="fine-print">Estes itens não estão compartilhados no Firestore; aparecem somente neste navegador.</p><div class="admin-comments">${local}</div></section>`:''}`;
  $$('[data-delete-comment]').forEach(button=>button.onclick=()=>deleteAdminComment(button.dataset.deleteComment));
  $$('[data-delete-local-comment]').forEach(button=>button.onclick=()=>deleteLocalDemoComment(Number(button.dataset.deleteLocalComment)));
}

$('#commentForm').onsubmit=async event=>{
  event.preventDefault();
  const formElement=event.currentTarget,user=auth.currentUser,text=String(new FormData(formElement).get('comment')||'').trim();
  if(text.length<8||text.length>500)return toast('O comentário deve ter entre 8 e 500 caracteres.');
  if(!user||user.isAnonymous||!user.emailVerified){pendingMemberAction='comment';accountModal('login','Entre em uma conta com e-mail confirmado para publicar um comentário.');return;}
  const button=formElement.querySelector('button[type="submit"]');if(button){button.disabled=true;button.textContent='PUBLICANDO…';}
  try{
    const name=String(currentUser?.name||user.displayName||user.email?.split('@')[0]||'Cliente').trim().slice(0,120);
    const now=serverTimestamp(),commentRef=doc(collection(db,'comments')),limitRef=doc(db,'commentLimits',user.uid),batch=writeBatch(db);
    batch.set(commentRef,{uid:user.uid,name,text,status:'published',createdAt:now});
    batch.set(limitRef,{uid:user.uid,lastCommentId:commentRef.id,lastSubmittedAt:now});
    await batch.commit();
    if(formElement?.reset)formElement.reset();
    toast('Comentário publicado para a comunidade.');
  }catch(error){console.error('Falha ao publicar comentário:',error);toast(friendlyFirestoreError(error));}
  finally{if(button){button.disabled=false;button.textContent='PUBLICAR COMENTÁRIO ↗';}}
};

renderAdminContent = function() {
  const el=$('#adminContent');if(!el)return;
  if(adminTab!=='discounts')stopBenefitsSubscriptions();
  if(adminTab==='products')return renderAdminProducts();
  if(adminTab==='orders')return renderAdminOrders();
  if(adminTab==='discounts')return renderAdminBenefits();
  if(adminTab==='customers')return renderAdminCustomers();
  if(adminTab==='messages'){
    return renderAdminMessages();
  }
  if(adminTab==='comments')return renderAdminComments();
  if(adminTab==='analytics')return renderFinanceAnalytics(el);
  return renderAdminOverview(el);
};

async function activateVerifiedAccount(user,{notify=true}={}) {
  if(!user?.emailVerified||user.isAnonymous)return null;
  try{const saved=await getDoc(doc(db,'customers',user.uid));if(saved.exists())customers=[...customers.filter(customer=>customer.uid!==user.uid),{...saved.data(),id:user.uid,uid:user.uid}];}
  catch(error){console.warn('Perfil opcional não carregado:',error);}
  currentUser=profileFor(user);isAdmin=await hasAdminAccess(user);
  try{
    const membership=await getVipMembership(user);
    currentUser.vip=membership?.status==='active';
    if(currentUser.vip&&notify)announceVipAccess(user);
  }catch(error){console.warn('O status VIP ainda não está disponível:',error);currentUser.vip=false;}
  memberNav();await refreshVipAccessNotice(user);
  return currentUser;
}

onAuthStateChanged(auth,async incomingUser=>{
  appliedCartCoupon=null;
  let user=incomingUser;
  if(user&&!user.isAnonymous){
    try{await reload(user);await user.getIdToken(true);}
    catch(error){console.warn('Não foi possível atualizar o estado de verificação do e-mail:',error);}
    if(auth.currentUser?.uid===user.uid)user=auth.currentUser;
  }
  if(user?.emailVerified&&!user.isAnonymous)await activateVerifiedAccount(user);
  else if(user?.isAnonymous){currentUser=profileFor(user);isAdmin=false;}
  else {currentUser=null;isAdmin=false;}
  memberNav();void refreshVipAccessNotice(user);updateCatalogSubscriptions();subscribeUserData(user);renderCart();
  if(user?.emailVerified&&!user.isAnonymous&&cartCoupon)void applyCartCoupon(cartCoupon);
  if(location.hash==='#admin')await openAdmin();
});

let refreshingVerificationOnReturn=false;
async function refreshVerificationOnReturn() {
  const user=auth.currentUser;
  if(!user||user.isAnonymous||refreshingVerificationOnReturn)return;
  refreshingVerificationOnReturn=true;
  try{
    const wasVerified=Boolean(currentUser?.emailVerified);
    await reload(user);
    if(user.emailVerified&&!wasVerified){
      await user.getIdToken(true);
      await activateVerifiedAccount(user);
      updateCatalogSubscriptions();subscribeUserData(user);renderCart();
      if(cartCoupon)void applyCartCoupon(cartCoupon);
    }
  }catch(error){console.warn('Não foi possível atualizar a verificação após retornar ao site:',error);}
  finally{refreshingVerificationOnReturn=false;}
}
window.addEventListener('focus',()=>void refreshVerificationOnReturn());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshVerificationOnReturn();});

$('#accountBtn').onclick=()=>currentUser&&!currentUser.isAnonymous?clientMenu():accountModal('login');
$('#clientMenuBtn').onclick=()=>clientMenu();
$('#vipJoinBtn').onclick=()=>vipForm();
$('#orderStatusBtn').onclick=()=>trackOrder();
$('#contactForm').onsubmit=async event=>{
  event.preventDefault();const formElement=event.currentTarget,form=new FormData(formElement),name=String(form.get('name')).trim(),email=String(form.get('email')).trim().toLowerCase(),phone=String(form.get('phone')||'').trim(),subject=String(form.get('subject')).trim(),message=String(form.get('message')).trim(),companyWebsite=String(form.get('companyWebsite')||'');
  if(name.length<1||name.length>120||!email||message.length<8||message.length>1500)return toast('Confira seu nome, e-mail e mensagem.');
  const button=formElement.querySelector('button[type="submit"]');button.disabled=true;button.textContent='ENVIANDO…';
  try{
    await createContactMessage({name,email,phone,subject:subject.slice(0,100),message,companyWebsite});
    if(!formElement?.reset)throw new Error('Formulário indisponível. Atualize a página e tente novamente.');
    formElement.reset();toast('Mensagem recebida pela GRAÇA.');
  }
  catch(error){console.error(error);toast(error.message||friendlyFirestoreError(error));}
  finally{button.disabled=false;button.textContent='ENVIAR MENSAGEM ↗';}
};
$('#searchInput').addEventListener('input',renderProducts);
$('#categoryFilter').addEventListener('change',renderProducts);
$('#sortFilter').addEventListener('change',renderProducts);
window.addEventListener('pageshow',event=>{if(event.persisted)window.location.reload();});
updateCatalogSubscriptions();
renderProducts();renderCart();memberNav();
const emailVerifiedReturn=new URL(location.href);
if(emailVerifiedReturn.searchParams.get('emailVerified')==='1'){
  emailVerifiedReturn.searchParams.delete('emailVerified');
  history.replaceState(null,'',emailVerifiedReturn.pathname+emailVerifiedReturn.search+emailVerifiedReturn.hash);
  toast('E-mail confirmado. Entre na sua conta para acessar a Comunidade VIP.');
}

