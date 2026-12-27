# Pagaments SkateDS 🛼 — botó «Pagar»/«Ordaindu» preparat (27/12/2026, v15.20.44, link omplert pel coordinador 27/12/2026, NO pujat encara)

Decisió d'Albert (27/12/2026): pagaments amb targeta/PayPal a totes les
apps DS; a l'app només hi diu «Pagar» (es/ca/gl) / «Ordaindu» (eu), la
tria es fa a la pàgina de pagament. SkateDS és prova gratuïta de 7 dies,
mai «gratis 100%».

## Punt de compra trobat
- Pro **15 €/any, clau de 365 dies lligada a un dispositiu**:
  `servidor.py` config `pro_precio="15 €/año"` (+ `bizum_telefono`),
  editables a Administració. Flux avui: `POST /api/pro/solicitar` →
  instruccions Bizum per correu → l'admin confirma → clau Pro per email
  → l'usuari l'activa al banner (`js/motores/roles.js` `pintarBanner`).
- **Problema trobat**: el botó «Fes-te Pro» del banner només posava el
  focus al camp de la clau; l'endpoint de sol·licitud no el crida cap
  pantalla del frontend. No s'ha canviat aquell comportament.

## Què s'ha preparat (15.20.44, còpia de treball, sense pujar)
- `servidor.py`: config `payment_link_pro=""` — **PAYMENT_LINK pendent
  d'omplir pel coordinador** (producte «SkateDS Pro», 15 €/any). Es pot
  omplir des d'Administració → Configuració (camp nou, 4 idiomes) sense
  tocar codi; la llista blanca de guardat l'accepta. L'estat de sessió
  exposa `payment_link_pro`, `pro_precio` i `email`.
- `js/motores/roles.js`: al banner Free, enllaç «Pagar»/«Ordaindu»
  (`free.pagar` es/ca/gl/eu) **només si el link és `https://`**, també
  amb la prova caducada; porta `client_reference_id=<email o usuari>` i
  `prefilled_email`. Buit = no es veu res nou; Bizum/clau intactes.
- `index.html`: `?v=` 15.20.43 → 15.20.44 (78 referències).

## Activació en rebre confirmació (webhook, peça en paral·lel — NO feta)
En `checkout.session.completed` amb `client_reference_id` = email/usuari:
generar clau Pro (només hash SHA-256 + pista, com ara), enviar-la per
email amb les instruccions actuals i marcar la sol·licitud `pagada`
(mateix camí que `_api_admin_pro_confirmar`). La clau continua lligada
al dispositiu on s'activi; el webhook no pot lligar-la ell.
Idempotència per id de sessió. Fins llavors, confirmació manual.

## Problemes / pendents
- README deia versió 15.20.42 amb producció 15.20.43: corregit a 15.20.44.
- Falta: crear producte/link, omplir `payment_link_pro`, webhook,
  decidir si el flux Bizum queda com a alternativa o es retira,
  reembossaments (manuals), veredicte real d'Albert.

## Actualització coordinador (27/12/2026)
- Producte i Payment Link creats a Stripe (live, 15 €, targeta/PayPal): https://buy.stripe.com/aFa9AUdl85s83M92d9a3u0b
- Placeholder omplert al codi. Activació Pro: manual des d'administració en rebre l'avís de pagament fins que el webhook estigui desplegat.
