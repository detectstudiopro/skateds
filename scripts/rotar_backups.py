#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════════════════════
#  ROTACIÓ DE COPIES DE SEGURETAT — SkateDS (MusicDetectStudio)
#
#  Política: conserva les N copies completes més recents a backups_locales,
#  les antigues les PDF-protegeix (zip + SHA-256 verificat), les documenta
#  en un manifiest i les retira del directori actiu NOMÉS després de
#  verificar que el zip és íntegre i el contingut idèntic.
#
#  · stdlib only (zipfile/hashlib/json/os/shutil/tempfile)
#  · idempotent: reexecutar no duplica ni perd res
#  · --dry-run: explica sense tocar res
#  · mai sobreescriu un zip existent (si cal, _v2)
#  · màquina d'estats: tot queda registrat a rotacio.log i rotacio-estat.json
#
#  ⚠️ PROHIBIT aplicar a res que no sigui el directori de copies indicat.
# ═══════════════════════════════════════════════════════════════════════════
import argparse, datetime, hashlib, json, os, re, shutil, sys, tempfile, zipfile

MANIFEST = "SHA256SUMS.txt"
ZIPDIR = os.path.expanduser("~/Backups-Comprimidos/AlbertAI-20261112/SkateDS-rotacion")
LOG = os.path.join(ZIPDIR, "rotacio.log")
ESTAT = os.path.join(ZIPDIR, "rotacio-estat.json")


def ara():
    return datetime.datetime.now().isoformat(timespec="seconds")


def log(missatge):
    os.makedirs(ZIPDIR, exist_ok=True)
    linia = "[%s] %s" % (ara(), missatge)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(linia + "\n")
    print(linia)


def sha256_fitxer(ruta):
    h = hashlib.sha256()
    with open(ruta, "rb") as f:
        for bloc in iter(lambda: f.read(1024 * 1024), b""):
            h.update(bloc)
    return h.hexdigest()


def sha256_arbre(relatives):
    """SHA-256 del conjunt ordenat {ruta: hash} — estable i comparable."""
    h = hashlib.sha256()
    for r in relatives:
        h.update(r.encode("utf-8"))
        h.update(b"\0")
        h.update(relatives[r].encode("utf-8"))
        h.update(b"\n")
    return h.hexdigest()


def llegeix_manifest(rel_dir):
    """Llegeix SHA256SUMS.txt → {ruta: hash}. None si no existeix."""
    ruta = os.path.join(rel_dir, MANIFEST)
    if not os.path.isfile(ruta):
        return None
    out = {}
    try:
        for linia in open(ruta, encoding="utf-8", errors="replace"):
            m = re.match(r"^([0-9a-fA-F]{64})\s+\*?(.+)$", linia.strip())
            if m:
                out[m.group(2).lstrip("./") if m.group(2).startswith("./") else m.group(2)] = m.group(1).lower()
    except Exception:
        return None
    return out or None


def inventari(rel_dir):
    """Tots els fitxers i symlinks → {ruta_relativa: sha256 o 'SYMLINK'}."""
    inv = {}
    for arrel, _, fitxers in os.walk(rel_dir):
        for f in fitxers:
            complet = os.path.join(arrel, f)
            rel = os.path.relpath(complet, rel_dir)
            if os.path.islink(complet):
                inv[rel] = "SYMLINK"
            else:
                inv[rel] = sha256_fitxer(complet)
    return inv


def verifica_manifest(rel_dir):
    """(ok, motiu): comprova que el contingut encorda amb el manifest.

    La linea del manifest sobre si mateix (SHA256SUMS.txt) es auto-referencial
    i no es pot validar (el seu hash canvia en afegir-se la propia linia):
    s'exclou explicitament de la comparacio.
    """
    man = llegeix_manifest(rel_dir)
    if man is None:
        return None, "sense manifest"
    man = {r: h for r, h in man.items() if r != MANIFEST}
    inv = inventari(rel_dir)
    if set(man) - set(inv):
        return False, "falten fitxers del manifest"
    diffs = [r for r, h in man.items() if r in inv and inv[r] != "SYMLINK" and inv[r] != h]
    if diffs:
        return False, "%d fitxers no coincideixen" % len(diffs)
    return True, "manifest ok (%d fitxers)" % len(man)


def comprimeix_verifica(nom, dir_origen, zipdir):
    """Crea el zip, verifica i retorna (ruta_zip, info). Llença excepció si falla."""
    os.makedirs(zipdir, exist_ok=True)
    base = os.path.join(zipdir, nom)
    ruta_zip = base + ".zip"
    n = 2
    while os.path.exists(ruta_zip):                      # mai sobreescriure
        altre = os.path.join(zipdir, "%s_v%d.zip" % (nom, n))
        if not os.path.exists(altre):
            ruta_zip = altre
            break
        n += 1
    with zipfile.ZipFile(ruta_zip, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for arrel, _, fitxers in os.walk(dir_origen):
            for f in fitxers:
                complet = os.path.join(arrel, f)
                z.write(complet, os.path.relpath(complet, dir_origen))
    info = {"zip": ruta_zip, "copia": nom, "data": ara()}
    with zipfile.ZipFile(ruta_zip) as z:
        bad = z.testzip()
        info["testzip"] = "ok" if bad is None else "CORRUPTE: %s" % bad
        if bad is not None:
            os.remove(ruta_zip)
            raise RuntimeError("zip corrupte: %s" % bad)
    tmp = tempfile.mkdtemp(prefix="rotaverif_")
    try:
        with zipfile.ZipFile(ruta_zip) as z:
            z.extractall(tmp)
        ext = tmp                      # el zip guarda rutas RELATIVES a la copia
        inv_o, inv_e = inventari(dir_origen), inventari(ext)
        if inv_o != inv_e:
            man_o, man_e = llegeix_manifest(dir_origen), llegeix_manifest(ext)
            miss = []
            for r, h in inv_o.items():
                if inv_e.get(r) != h:
                    miss.append(r)
            raise RuntimeError("contingut diferent: %s" % (miss[:5] or "estructura"))
        info["fitxers"] = len(inv_e)
        info["sha256_contingut"] = sha256_arbre(inv_e)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    info["sha256_zip"] = sha256_fitxer(ruta_zip)
    info["bytes"] = os.path.getsize(ruta_zip)
    info["verificat"] = True
    with open(os.path.join(zipdir, nom + ".manifest.json"), "w", encoding="utf-8") as f:
        json.dump(info, f, ensure_ascii=False, indent=1)
    return ruta_zip, info


def escaneja(backups_dir, min_antig, keep):
    """Classifica les copies i decideix què es conserva."""
    ara_t = datetime.datetime.now().timestamp()
    copies = []
    for nom in sorted(os.listdir(backups_dir)):
        ruta = os.path.join(backups_dir, nom)
        if not os.path.isdir(ruta) or nom.startswith("."):
            continue
        mtime = os.path.getmtime(ruta)
        antig_min = (ara_t - mtime) / 60
        vm, motiu = verifica_manifest(ruta)
        estat = {
            "nom": nom, "ruta": ruta, "mtime": mtime, "antig_min": round(antig_min, 1),
            "manifest": vm, "motiu": motiu,
            "en_proces": antig_min < min_antig,
            "bytes": sum(os.path.getsize(os.path.join(a, f)) for a, _, fs in os.walk(ruta) for f in fs),
        }
        if estat["en_proces"]:
            estat["accio"] = "conservar (possiblement en escriptura)"
        elif vm is False:
            estat["accio"] = "conservar (manifest no concorda — possible escritura)"
        else:
            estat["accio"] = "candidata"
        copies.append(estat)
    cands = sorted([c for c in copies if c["accio"] == "candidata"], key=lambda c: -c["mtime"])
    for i, c in enumerate(cands):
        c["accio"] = "conservar (top %d)" % keep if i < keep else "retirar"
    return copies


def estat_llegeix():
    try:
        return json.load(open(ESTAT, encoding="utf-8"))
    except Exception:
        return {"execucions": [], "retirades": {}}


def main():
    ap = argparse.ArgumentParser(description="Rotació de copies de SkateDS")
    ap.add_argument("--dir", default=os.path.expanduser("~/MusicDetectStudio/backups_locales"))
    ap.add_argument("--zipdir", default=ZIPDIR)
    ap.add_argument("--keep", type=int, default=5, help="copies completes a conservar")
    ap.add_argument("--min-antig", type=float, default=5, help="minuts per considerar una copia establ")
    ap.add_argument("--dry-run", action="store_true", help="explica sense modificar res")
    ap.add_argument("--verbose", "-v", action="store_true")
    a = ap.parse_args()

    if not os.path.isdir(a.dir):
        log("ERROR: no existeix %s" % a.dir)
        return 2
    est = estat_llegeix()
    log("── execició%s · dir=%s · keep=%d · min-antig=%d min ──"
        % (" [DRY-RUN]" if a.dry_run else "", a.dir, a.keep, a.min_antig))

    copies = escaneja(a.dir, a.min_antig, a.keep)
    per_retirar = [c for c in copies if c["accio"] == "retirar"]
    log("detectades %d copies · %d a conservar · %d a retirar"
        % (len(copies), len([c for c in copies if c["accio"].startswith("conservar")]), len(per_retirar)))
    if a.verbose or a.dry_run:
        for c in copies:
            log("  · %-52s %8.1f MB  %-28s %s" % (c["nom"][:52], c["bytes"] / 1e6, c["accio"], c["motiu"]))

    fets = []
    for c in per_retirar:
        if a.dry_run:
            log("  [DRY-RUN] es retiraria: %s (%.1f MB) → zip verificat" % (c["nom"], c["bytes"] / 1e6))
            continue
        try:
            ruta_zip, info = comprimeix_verifica(c["nom"], c["ruta"], a.zipdir)
            # verificació final abans de tocar l'original
            ok, motiu = verifica_manifest(c["ruta"])
            if ok is False:
                log("  ⚠️ %s: NO es retira (%s)" % (c["nom"], motiu))
                continue
            log("  ✅ %s → %s (%.1f MB, %d fitxers) verificat" %
                (c["nom"], os.path.basename(ruta_zip), info["bytes"] / 1e6, info["fitxers"]))
            shutil.rmtree(c["ruta"])
            est["retirades"][c["nom"]] = info
            fets.append(c["nom"])
            log("  🗑️ original retirat: %s" % c["nom"])
        except Exception as e:
            log("  ❌ %s: ERROR (%s) — original CONSERVAT" % (c["nom"], e))

    if not a.dry_run:
        est["execucions"].append({"data": ara(), "retirades": fets, "keep": a.keep})
        json.dump(est, open(ESTAT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    lliure = shutil.disk_usage(a.dir).free / 1e9
    log("fi · espai lliure ara: %.1f GB" % lliure)
    return 0


if __name__ == "__main__":
    sys.exit(main())
