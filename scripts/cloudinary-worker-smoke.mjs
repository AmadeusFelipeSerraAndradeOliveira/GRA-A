import { generateKeyPairSync, sign } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../cloudinary-worker/src/index.js', import.meta.url), 'utf8');
const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const signingJwk = { ...publicKey.export({ format: 'jwk' }), kid: 'worker-smoke-key', alg: 'RS256', use: 'sig' };
const realFetch = globalThis.fetch;
globalThis.fetch = async url => {
  if (String(url).includes('securetoken@system.gserviceaccount.com')) {
    return new Response(JSON.stringify({ keys: [signingJwk] }), { status: 200 });
  }
  if (String(url).includes('/documents/admins/')) return new Response('', { status: 404 });
  throw new Error(`Fetch inesperado no teste: ${url}`);
};

const projectId = 'graca-454ff';
const origin = 'http://127.0.0.1:5501';
const env = { FIREBASE_PROJECT_ID: projectId, ALLOWED_ORIGINS: origin };
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
function firebaseToken({ admin = false, anonymous = false } = {}) {
  const header = encode({ alg: 'RS256', kid: signingJwk.kid, typ: 'JWT' });
  const now = Math.floor(Date.now() / 1000);
  const claims = encode({
    aud: projectId,
    iss: `https://securetoken.google.com/${projectId}`,
    sub: `smoke-${admin ? 'admin' : anonymous ? 'anonymous' : 'member'}`,
    iat: now,
    exp: now + 3600,
    email_verified: !anonymous,
    ...(admin ? { admin: true } : {}),
    firebase: { sign_in_provider: anonymous ? 'anonymous' : 'password' }
  });
  const input = `${header}.${claims}`;
  return `${input}.${sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url')}`;
}

async function assertStatus(name, request, expected) {
  const response = await worker.fetch(request, env);
  if (response.status !== expected) throw new Error(`${name}: esperado HTTP ${expected}, recebido ${response.status}.`);
  process.stdout.write(`PASS: ${name} (HTTP ${expected}).\n`);
}

try {
  await assertStatus('origem externa recusada antes de validar o upload', new Request('https://worker.test/upload', {
    method: 'POST', headers: { Origin: 'https://origem-nao-autorizada.example' }
  }), 403);
  await assertStatus('upload sem token recusado', new Request('https://worker.test/upload', {
    method: 'POST', headers: { Origin: origin }
  }), 401);
  await assertStatus('conta anônima recusada', new Request('https://worker.test/upload', {
    method: 'POST', headers: { Origin: origin, Authorization: `Bearer ${firebaseToken({ anonymous: true })}` }
  }), 401);
  await assertStatus('conta comum sem papel de administrador recusada', new Request('https://worker.test/upload', {
    method: 'POST', headers: { Origin: origin, Authorization: `Bearer ${firebaseToken()}` }
  }), 403);
  await assertStatus('administrador autenticado chega à validação do conteúdo sem iniciar upload', new Request('https://worker.test/upload', {
    method: 'POST', headers: { Origin: origin, Authorization: `Bearer ${firebaseToken({ admin: true })}` }
  }), 400);
  const remoteImage = new FormData();
  remoteImage.append('sourceUrl', 'https://images.example.com/photo.jpg');
  await assertStatus('URL HTTPS de imagem passa pela validação e não alcança o Cloudinary sem segredos configurados', new Request('https://worker.test/upload', {
    method: 'POST', headers: { Origin: origin, Authorization: `Bearer ${firebaseToken({ admin: true })}` }, body: remoteImage
  }), 503);
  const invalidFile = new FormData();
  invalidFile.append('file', new File(['conteúdo não aceito'], 'photo.gif', { type: 'image/gif' }));
  await assertStatus('formato de arquivo não permitido é recusado', new Request('https://worker.test/upload', {
    method: 'POST', headers: { Origin: origin, Authorization: `Bearer ${firebaseToken({ admin: true })}` }, body: invalidFile
  }), 400);
} finally {
  globalThis.fetch = realFetch;
}
