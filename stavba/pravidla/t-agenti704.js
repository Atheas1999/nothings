/* nothings.me – me704: z e-mailových domén AI agentů (nastaveni/agenti) nejde založit deník.
   Stávající deníky píšou dál, pozvánka má přednost, seznam mění jen správce. */
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { setLogLevel } = require('firebase/app'); setLogLevel('silent');
const { doc, setDoc, getDoc, deleteDoc, writeBatch, serverTimestamp, increment, Timestamp } = require('firebase/firestore');
let zle = 0, pocet = 0;
const pokus = async (popis, maProjit, akce) => { let proslo, chyba = ''; try { await akce(); proslo = true; } catch (e) { proslo = false; chyba = String(e && e.message || e).slice(0, 160); } pocet++; if (proslo !== maProjit) zle++; console.log((proslo === maProjit ? 'ok    | ' : (proslo ? 'DÍRA   | ' : 'ROZBITO | ')) + popis + (proslo !== maProjit && chyba ? '  [' + chyba + ']' : '')); };
const ano = (p, a) => pokus(p, true, a), ne = (p, a) => pokus(p, false, a);
(async () => {
  const pravidla = fs.readFileSync(path.join(__dirname, 'pravidla-pod-testem', 'firestore.rules'), 'utf8');
  const spravceMail = (/request\.auth\.token\.email in \[\s*'([^']+)'/.exec(pravidla) || [])[1];
  console.log('\n== SCHRÁNKY AI AGENTŮ (me704)');
  const env = await initializeTestEnvironment({ projectId: 'demo-nothings', firestore: { rules: pravidla, host: '127.0.0.1', port: 8085 } });
  await env.clearFirestore();
  const kdo = (uid, email, zpusob) => env.authenticatedContext(uid, { email, email_verified: true, firebase: { sign_in_provider: zpusob || 'password' } }).firestore();
  const bez = f => env.withSecurityRulesDisabled(c => f(c.firestore()));
  const zaloz = (uid, email, jmeno) => { const d = kdo(uid, email); const b = writeBatch(d); b.set(doc(d, 'denik', jmeno), { uid, createdAt: serverTimestamp() }); b.set(doc(d, 'ucty', uid), { jmeno, email, createdAt: Date.now() }); return b.commit(); };
  const SP = kdo('uidSp', spravceMail, 'google.com'), LID = kdo('uidL', 'clovek@example.com');
  const seznam = { domeny: ['agentmail.to', 'mail.grokbot.com', 'nylas.email'], updatedAt: 1 };
  await bez(async d => {
    await setDoc(doc(d, 'nastaveni', 'registrace'), { otevrena: true, updatedAt: 1 });
    await setDoc(doc(d, 'denik', 'stary'), { uid: 'uidS', createdAt: Timestamp.fromMillis(Date.now() - 864e5) });
    await setDoc(doc(d, 'ucty', 'uidS'), { jmeno: 'stary', email: 'stary@agentmail.to', createdAt: 1 });
    await setDoc(doc(d, 'zaznamy', 'stary'), { pocet: 0, posledni: '', ted: 0, dnes: 0 });
    await setDoc(doc(d, 'pozvani', 'pozvany@agentmail.to'), { createdAt: 1 });
  });
  await ano('bez uloženého seznamu se zakládá jako dřív', () => zaloz('u0', 'x@agentmail.to', 'prvni'));
  await ne('člověk seznam nezmění', () => setDoc(doc(LID, 'nastaveni', 'agenti'), seznam));
  await ne('správce: pole navíc neprojde', () => setDoc(doc(SP, 'nastaveni', 'agenti'), { ...seznam, x: 1 }));
  await ne('správce: domény musí být seznam', () => setDoc(doc(SP, 'nastaveni', 'agenti'), { domeny: 'agentmail.to', updatedAt: 1 }));
  await ne('správce: přes 200 domén neprojde', () => setDoc(doc(SP, 'nastaveni', 'agenti'), { domeny: Array.from({ length: 201 }, (_, i) => 'a' + i + '.com'), updatedAt: 1 }));
  await ano('správce seznam uloží', () => setDoc(doc(SP, 'nastaveni', 'agenti'), seznam));
  await ano('stránka /start si seznam přečte', () => getDoc(doc(LID, 'nastaveni', 'agenti')));
  await ne('agentmail.to s plusem nezaloží', () => zaloz('u1', 'bot+nothings@agentmail.to', 'agent1'));
  await ne('velká písmena nepomůžou', () => zaloz('u2', 'Joe@AgentMail.TO', 'agent2'));
  await ne('mail.grokbot.com nezaloží', () => zaloz('u3', 'bot+nothings@mail.grokbot.com', 'agent3'));
  await ne('subdoména (app.nylas.email) nezaloží', () => zaloz('u4', 'bot@app.nylas.email', 'agent4'));
  await ano('běžný e-mail založí', () => zaloz('u5', 'clovek@example.com', 'clovek1'));
  await ano('doména, která jen podobně končí, založí', () => zaloz('u6', 'a@notagentmail.to', 'clovek2'));
  await ano('nadřazená doména (grokbot.com) založí', () => zaloz('u7', 'a@grokbot.com', 'clovek3'));
  await ano('jméno domény před zavináčem nevadí', () => zaloz('u8', 'agentmail.to@example.co.uk', 'clovek4'));
  await ano('pozvaný založí i ze zakázané domény', () => zaloz('u9', 'pozvany@agentmail.to', 'pozvany1'));
  await ano('stávající deník z té domény píše dál', () => { const d = kdo('uidS', 'stary@agentmail.to'); const b = writeBatch(d); b.set(doc(d, 'zaznamy', 'stary'), { pocet: 1, posledni: 'galerie-v2/a1', ted: increment(1), dnes: increment(1), cas: serverTimestamp() }, { merge: true }); b.set(doc(d, 'denik', 'stary', 'galerie-v2', 'a1'), { id: 'a1', title: 't', notes: '<p>x</p>', deleted: false, updatedAt: Date.now() }); return b.commit(); });
  await ne('člověk seznam nesmaže', () => deleteDoc(doc(LID, 'nastaveni', 'agenti')));
  console.log((zle ? 'CHYB: ' + zle : 'vše v pořádku') + ' (' + pocet + ' pokusů)');
  await env.cleanup();
  process.exit(zle ? 1 : 0);
})();
