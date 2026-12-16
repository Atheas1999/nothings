#!/usr/bin/env python3
"""me646: move a journal to a new name (address), e.g. amilem -> ami.

Runs in Google Cloud Shell under a project owner account. It writes to Firestore
directly, OUTSIDE the security rules, so every step is separate and the old
journal is never changed or deleted by this script.

    pip install --user google-cloud-firestore
    python3 prejmenuj-denik.py kontrola  amilem ami   # reads only
    python3 prejmenuj-denik.py kopie     amilem ami   # copies content to the new name
    python3 prejmenuj-denik.py porovnani amilem ami   # reads only, compares both
    python3 prejmenuj-denik.py prepni    amilem ami   # switches the account to the new name
    python3 prejmenuj-denik.py zpet      amilem ami   # undoes "prepni"
    python3 prejmenuj-denik.py smaz      amilem ami   # backs up and deletes the OLD copy (irreversible)

Photos live under u/<uid>/ in Storage (keyed by account, not by journal name),
so nothing is copied there and photo links stay valid.

Never use "Delete journal" in /admin on the old name afterwards: it would also
delete the account and all photos of the owner.
"""
import re
import sys

from google.cloud import firestore

PROJEKT = 'nothings-me'
TVAR = re.compile(r'^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$')
# Documents outside denik/<name> that are keyed by the journal name and copied as they are.
VEDLE_KOPIE = ['zaznamy', 'predplatne']
# Documents moved only at the switch (they make the journal visible in the feed and in search).
VEDLE_PREPNI = ['sdilene', 'vyhledavace']
DAVKA = 300


def strom(db, koren):
    """All documents under denik/<name>, as {relative path: data}.

    list_documents() also returns "missing" parents (logy/<page id>, nyni/<page id>)
    that exist only because they hold a subcollection.
    """
    vysledek = {}

    def projdi(ref, predpona):
        for kol in ref.collections():
            for d in kol.list_documents():
                cesta = predpona + kol.id + '/' + d.id
                snimek = d.get()
                if snimek.exists:
                    vysledek[cesta] = snimek.to_dict()
                projdi(d, cesta + '/')

    projdi(db.document('denik/' + koren), '')
    return vysledek


def podle_kolekci(dokumenty):
    pocty = {}
    for cesta in dokumenty:
        casti = cesta.split('/')
        klic = '/'.join(c if i % 2 == 0 else '*' for i, c in enumerate(casti[:-1]))
        pocty[klic] = pocty.get(klic, 0) + 1
    return pocty


def zminky(hodnota, stare, kde, nalezy):
    """Report strings that mention the old name and any document references."""
    if isinstance(hodnota, str):
        if re.search(r'(^|[^a-z0-9-])' + re.escape(stare) + r'([^a-z0-9-]|$)', hodnota):
            nalezy.append(kde)
    elif isinstance(hodnota, firestore.DocumentReference):
        nalezy.append(kde + ' (odkaz na dokument ' + hodnota.path + ')')
    elif isinstance(hodnota, dict):
        for k, v in hodnota.items():
            zminky(v, stare, kde + '.' + k, nalezy)
    elif isinstance(hodnota, list):
        for i, v in enumerate(hodnota):
            zminky(v, stare, kde + '[' + str(i) + ']', nalezy)


def vlastnik(db, stare):
    denik = db.document('denik/' + stare).get()
    if not denik.exists:
        sys.exit('STOP: deník ' + stare + ' neexistuje.')
    uid = denik.get('uid')
    ucet = db.document('ucty/' + uid).get()
    return denik, uid, ucet


def kontrola(db, stare, nove):
    denik, uid, ucet = vlastnik(db, stare)
    chyby = []
    if not ucet.exists:
        chyby.append('účet vlastníka neexistuje')
    elif ucet.get('jmeno') != stare:
        chyby.append('účet vlastníka ukazuje na deník ' + str(ucet.get('jmeno')))
    if db.document('denik/' + nove).get().exists:
        chyby.append('deník ' + nove + ' už existuje')
    if db.document('stara-jmena/' + nove).get().exists:
        chyby.append('adresa ' + nove + ' je zamčená po smazaném deníku')
    if db.document('blokovane/' + nove).get().exists:
        chyby.append('adresa ' + nove + ' je zablokovaná')
    obsah = strom(db, stare)
    print('Deník ' + stare + ': ' + str(len(obsah)) + ' dokumentů')
    for k, n in sorted(podle_kolekci(obsah).items()):
        print('  ' + k + ': ' + str(n))
    for k in VEDLE_KOPIE + VEDLE_PREPNI:
        print('  ' + k + '/' + stare + ': ' + ('je' if db.document(k + '/' + stare).get().exists else 'není'))
    nalezy = []
    for cesta, data in obsah.items():
        zminky(data, stare, cesta, nalezy)
    print('Zmínky starého jména v obsahu: ' + str(len(nalezy)))
    for n in nalezy[:40]:
        print('  ' + n)
    if chyby:
        sys.exit('STOP: ' + '; '.join(chyby))
    print('Kontrola v pořádku, nic se nezapsalo.')


def kopie(db, stare, nove):
    denik, uid, ucet = vlastnik(db, stare)
    cil = db.document('denik/' + nove).get()
    if cil.exists and cil.get('uid') != uid:
        sys.exit('STOP: deník ' + nove + ' patří jinému účtu.')
    if db.document('stara-jmena/' + nove).get().exists:
        sys.exit('STOP: adresa ' + nove + ' je zamčená.')
    obsah = strom(db, stare)
    zapisy = [('denik/' + nove, denik.to_dict())]
    zapisy += [('denik/' + nove + '/' + c, d) for c, d in sorted(obsah.items())]
    for k in VEDLE_KOPIE:
        s = db.document(k + '/' + stare).get()
        if s.exists:
            zapisy.append((k + '/' + nove, s.to_dict()))
    for i in range(0, len(zapisy), DAVKA):
        davka = db.batch()
        for cesta, data in zapisy[i:i + DAVKA]:
            davka.set(db.document(cesta), data)
        davka.commit()
    print('Zkopírováno ' + str(len(zapisy)) + ' dokumentů pod jméno ' + nove + '. Starý deník beze změny.')


def porovnej(db, stare, nove):
    a, b = strom(db, stare), strom(db, nove)
    rozdily = []
    rozdily += ['chybí v novém: ' + c for c in sorted(set(a) - set(b))]
    rozdily += ['navíc v novém: ' + c for c in sorted(set(b) - set(a))]
    rozdily += ['jiný obsah: ' + c for c in sorted(set(a) & set(b)) if a[c] != b[c]]
    for k in VEDLE_KOPIE:
        x, y = db.document(k + '/' + stare).get(), db.document(k + '/' + nove).get()
        if x.exists != y.exists or (x.exists and x.to_dict() != y.to_dict()):
            rozdily.append('jiný dokument: ' + k)
    x, y = db.document('denik/' + stare).get(), db.document('denik/' + nove).get()
    if not y.exists or x.to_dict() != y.to_dict():
        rozdily.append('jiný dokument deníku (uid, createdAt)')
    return a, rozdily


def porovnani(db, stare, nove):
    a, rozdily = porovnej(db, stare, nove)
    print('Starý deník: ' + str(len(a)) + ' dokumentů. Rozdílů: ' + str(len(rozdily)))
    for r in rozdily[:60]:
        print('  ' + r)
    if rozdily:
        sys.exit('STOP: kopie nesedí. Pusť znovu "kopie" a pak "porovnani".')
    print('Kopie sedí dokument po dokumentu.')


def prepni(db, stare, nove):
    denik, uid, ucet = vlastnik(db, stare)
    if not ucet.exists or ucet.get('jmeno') != stare:
        sys.exit('STOP: účet neukazuje na ' + stare + '.')
    a, rozdily = porovnej(db, stare, nove)
    if rozdily:
        sys.exit('STOP: kopie nesedí (' + str(len(rozdily)) + ' rozdílů). Nic se nepřepnulo.')
    davka = db.batch()
    davka.update(db.document('ucty/' + uid), {'jmeno': nove})
    # Address lock: nobody else may take the old name once the old journal is removed.
    davka.set(db.document('stara-jmena/' + stare), {'uid': uid})
    for k in VEDLE_PREPNI:
        s = db.document(k + '/' + stare).get()
        if s.exists:
            davka.set(db.document(k + '/' + nove), s.to_dict())
            davka.delete(db.document(k + '/' + stare))
    davka.commit()
    print('Přepnuto: účet teď patří k deníku ' + nove + '. Starý deník ' + stare + ' zůstal celý (bez feedu a vyhledávačů).')


def zpet(db, stare, nove):
    denik, uid, ucet = vlastnik(db, stare)
    if not ucet.exists or ucet.get('jmeno') != nove:
        sys.exit('STOP: účet neukazuje na ' + nove + ', není co vracet.')
    davka = db.batch()
    davka.update(db.document('ucty/' + uid), {'jmeno': stare})
    davka.delete(db.document('stara-jmena/' + stare))
    for k in VEDLE_PREPNI:
        s = db.document(k + '/' + nove).get()
        if s.exists:
            davka.set(db.document(k + '/' + stare), s.to_dict())
            davka.delete(db.document(k + '/' + nove))
    davka.commit()
    print('Vráceno: účet zase patří k deníku ' + stare + '. Kopie pod jménem ' + nove + ' zůstala, smazat ji je zvláštní krok.')


def smaz(db, stare, nove):
    """Delete the old copy after the switch. Keeps stara-jmena/<old> (address lock).

    Only when the account already points to the new name, both journals have the same
    owner and every old document exists in the new journal (the new one may have more:
    the owner keeps writing there). A JSON backup is written first.
    """
    import json
    denik, uid, ucet = vlastnik(db, stare)
    novy = db.document('denik/' + nove).get()
    if not ucet.exists or ucet.get('jmeno') != nove:
        sys.exit('STOP: účet neukazuje na ' + nove + '. Nic se nesmazalo.')
    if not novy.exists or novy.get('uid') != uid:
        sys.exit('STOP: nový deník nepatří stejnému účtu. Nic se nesmazalo.')
    if not db.document('stara-jmena/' + stare).get().exists:
        sys.exit('STOP: chybí zámek adresy ' + stare + '. Nic se nesmazalo.')
    a, b = strom(db, stare), strom(db, nove)
    chybi = sorted(set(a) - set(b))
    if chybi:
        sys.exit('STOP: v novém deníku chybí ' + str(len(chybi)) + ' dokumentů (' + ', '.join(chybi[:5]) + '). Nic se nesmazalo.')
    vedle = {k + '/' + stare: db.document(k + '/' + stare).get() for k in VEDLE_KOPIE + VEDLE_PREPNI}
    zaloha = {'denik/' + stare: denik.to_dict()}
    zaloha.update({'denik/' + stare + '/' + c: d for c, d in a.items()})
    zaloha.update({c: s.to_dict() for c, s in vedle.items() if s.exists})
    soubor = 'zaloha-' + stare + '.json'
    with open(soubor, 'w', encoding='utf8') as f:
        json.dump(zaloha, f, ensure_ascii=False, indent=1, default=str)
    cesty = ['denik/' + stare + '/' + c for c in sorted(a, key=lambda c: -c.count('/'))]
    cesty += [c for c, s in vedle.items() if s.exists]
    cesty.append('denik/' + stare)
    for i in range(0, len(cesty), DAVKA):
        davka = db.batch()
        for c in cesty[i:i + DAVKA]:
            davka.delete(db.document(c))
        davka.commit()
    zbylo = strom(db, stare)
    print('Záloha: ' + soubor + ' (' + str(len(zaloha)) + ' dokumentů). Smazáno: ' + str(len(cesty)) + '. Zbylo pod denik/' + stare + ': ' + str(len(zbylo)) + '. Zámek adresy zůstal.')


KROKY = {'kontrola': kontrola, 'kopie': kopie, 'porovnani': porovnani, 'prepni': prepni, 'zpet': zpet, 'smaz': smaz}

if __name__ == '__main__':
    if len(sys.argv) != 4 or sys.argv[1] not in KROKY:
        sys.exit(__doc__)
    krok, stare, nove = sys.argv[1:]
    if not TVAR.match(stare) or not TVAR.match(nove) or stare == nove:
        sys.exit('STOP: neplatné jméno.')
    KROKY[krok](firestore.Client(project=PROJEKT), stare, nove)
