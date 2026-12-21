import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageName = process.env.ANDROID_APPLICATION_ID ?? 'app.pfotennetz';
// Der Standard bleibt der geschlossene Testtrack (`alpha`). Für die
// Produktionsspur `GOOGLE_PLAY_TRACK=production` setzen; ein bereits
// verwendeter versionCode wird von Google abgelehnt.
const track = process.env.GOOGLE_PLAY_TRACK ?? 'alpha';
const releaseNotes =
  process.env.GOOGLE_PLAY_RELEASE_NOTES ??
  'Neu in 0.5.5: Nutzer:innen können andere blockieren – im Profil und in beiden Chats, mit Verwaltung unter „Profil → Blockierte Nutzer:innen“. Blockierte Personen können keine Nachrichten, Kontakt- oder Betreuungsanfragen mehr senden. Außerdem: Link zur Kontolöschung und vollständige Löschung der zugehörigen Dateien. Die Eingabezeile im Chat liegt nicht mehr hinter der Android-Navigationsleiste.';
const expectedServiceAccount =
  process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_EMAIL ??
  'pfotennetz-play-upload@pfotennetz.iam.gserviceaccount.com';
const keyPath = path.resolve(
  rootDir,
  process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_KEY_PATH ??
    'apps/mobile/.secrets/google-play-service-account.json'
);
const aabPath = path.resolve(
  rootDir,
  process.env.ANDROID_AAB_PATH ??
    'apps/mobile/android/app/build/outputs/bundle/release/app-release.aab'
);
// R8 ist in Release-Builds aktiv, deshalb gehört zu jedem Build eine
// Mapping-Datei. Sie wird mit hochgeladen, damit Play Absturzberichte
// entobfuskiert darstellen kann. Der Dateityp heißt in der API `proguard`,
// und der Upload muss vor dem Commit des Edits passieren.
const mappingPath = path.resolve(
  rootDir,
  process.env.ANDROID_MAPPING_PATH ??
    'apps/mobile/android/app/build/outputs/mapping/release/mapping.txt'
);

function base64Url(value) {
  return Buffer.from(value).toString('base64url');
}

function createJwt(serviceAccount) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64Url(
    JSON.stringify({
      iss: serviceAccount.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );
  const unsigned = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  return `${unsigned}.${signer.sign(serviceAccount.private_key.replace(/\\n/g, '\n'), 'base64url')}`;
}

async function responseBody(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function request(url, options = {}) {
  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    const cause = error.cause?.code ?? error.cause?.message ?? error.message;
    throw new Error(`Netzwerkfehler bei ${url}: ${cause}`);
  }
  const body = await responseBody(response);
  if (!response.ok) {
    throw new Error(`Google Play API ${response.status}: ${JSON.stringify(body)}`);
  }
  return body;
}

async function getAccessToken(serviceAccount) {
  const body = await request('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: createJwt(serviceAccount),
    }),
  });
  return body.access_token;
}

async function main() {
  const [serviceAccount, aab] = await Promise.all([
    fs.readFile(keyPath, 'utf8').then(JSON.parse),
    fs.readFile(aabPath),
  ]);
  if (serviceAccount.client_email !== expectedServiceAccount) {
    throw new Error(
      `Falscher Google-Play-Service-Account: ${serviceAccount.client_email ?? 'unbekannt'}. ` +
        `Erwartet wird ${expectedServiceAccount}. ` +
        `Setze GOOGLE_PLAY_SERVICE_ACCOUNT_KEY_PATH auf den passenden JSON-Schlüssel.`
    );
  }
  const token = await getAccessToken(serviceAccount);
  const authorization = { Authorization: `Bearer ${token}` };
  const apiRoot = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(packageName)}`;

  const edit = await request(`${apiRoot}/edits`, {
    method: 'POST',
    headers: { ...authorization, 'content-type': 'application/json' },
    body: '{}',
  });
  const editRoot = `${apiRoot}/edits/${edit.id}`;
  const uploadRoot = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${encodeURIComponent(packageName)}/edits/${edit.id}`;

  const bundle = await request(`${uploadRoot}/bundles`, {
    method: 'POST',
    headers: {
      ...authorization,
      'content-type': 'application/octet-stream',
      'content-length': String(aab.byteLength),
    },
    body: aab,
  });
  const versionCode = String(bundle.versionCode);

  try {
    const mapping = await fs.readFile(mappingPath);
    await request(`${uploadRoot}/apks/${versionCode}/deobfuscationFiles/proguard`, {
      method: 'POST',
      headers: {
        ...authorization,
        'content-type': 'application/octet-stream',
        'content-length': String(mapping.byteLength),
      },
      body: mapping,
    });
    console.log(`Mapping-Datei hochgeladen: ${path.relative(rootDir, mappingPath)}`);
  } catch (error) {
    console.warn(
      `Mapping-Datei nicht hochgeladen (${path.relative(rootDir, mappingPath)}): ${
        error instanceof Error ? error.message : error
      }`
    );
  }

  await request(`${editRoot}/tracks/${encodeURIComponent(track)}`, {
    method: 'PUT',
    headers: { ...authorization, 'content-type': 'application/json' },
    body: JSON.stringify({
      track,
      releases: [
        {
          versionCodes: [versionCode],
          status: 'completed',
          releaseNotes: [{ language: 'de-DE', text: releaseNotes }],
        },
      ],
    }),
  });

  // Ein Edit committet alle Änderungen, die in ihm stecken – auch offene Drafts
  // fremder Tracks, die in der Play Console angelegt wurden. Genau so landete
  // 0.5.1 versehentlich in der Einreichung "Geschlossener Test – Ceta".
  //
  // Ein Track ohne Releases (`releases: []`) ist leer, nicht "draft": `.some`
  // liefert dort `false`. Als echter Draft gilt ein Release, das den Status
  // `draft` hat UND mindestens eine Versionsnummer enthält – leere Platzhalter
  // Releases, die die Console je nach Konto anlegt, blockieren sonst den Commit.
  const trackList = await request(`${editRoot}/tracks`, { headers: authorization });
  const isDraftRelease = (candidateRelease) =>
    candidateRelease?.status === 'draft' &&
    Array.isArray(candidateRelease.versionCodes) &&
    candidateRelease.versionCodes.length > 0;
  const strayDrafts = (trackList.tracks ?? []).filter(
    (candidate) =>
      candidate.track !== track && (candidate.releases ?? []).some(isDraftRelease)
  );
  if (strayDrafts.length > 0 && process.env.GOOGLE_PLAY_ALLOW_STRAY_DRAFTS !== '1') {
    throw new Error(
      'Andere Tracks enthalten offene Draft-Releases, die dieser Commit mitveröffentlichen würde: ' +
        `${strayDrafts.map((candidate) => candidate.track).join(', ')}. ` +
        'Bitte in der Play Console entfernen (oder GOOGLE_PLAY_ALLOW_STRAY_DRAFTS=1 setzen).'
    );
  }

  // Nach einer Ablehnung verweigert die API das automatische Einreichen
  // ("Changes cannot be sent for review automatically"). Mit
  // GOOGLE_PLAY_CHANGES_NOT_SENT_FOR_REVIEW=1 wird der Edit nur committet und
  // erscheint in der Play Console als offene Änderung, die dort manuell zur
  // Prüfung gesendet wird.
  const commitQuery =
    process.env.GOOGLE_PLAY_CHANGES_NOT_SENT_FOR_REVIEW === '1'
      ? '?changesNotSentForReview=true'
      : '';

  await request(`${editRoot}:commit${commitQuery}`, {
    method: 'POST',
    headers: { ...authorization, 'content-type': 'application/json' },
    body: '{}',
  });

  console.log(
    `Google Play upload successful: ${packageName}, track ${track}, versionCode ${versionCode}`
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
