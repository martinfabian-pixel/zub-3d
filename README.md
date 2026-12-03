# ZUB. a zubná ambulancia MUDr. Simony Fabian

**[Verejná 3D prezentácia](https://martinfabian-pixel.github.io/zub-3d/)** · **[Pracovný náhľad webu ambulancie](https://martinfabian-pixel.github.io/zub-3d-motion-preview/navrh-ambulancie/)**

Príbeh vedie od celého chrupu k dolnej ľavej šestke **36** a jej rezu. Keď sa rez uzavrie, šestka sa vráti do oblúka a kamera sa vzdiali na mapu chrupu. V **Mape chrupu** nájdete čísla FDI pri všetkých 28 zuboch horného a dolného oblúka. Ťuknutím na korunku alebo jej číslo otvoríte anatomický model daného zuba aj s koreňmi. Môžete si ho otočiť, pozrieť jeho ilustračné vnútro a prečítať si, ako ho spoznáte a na čo slúži. Šípkami vedľa čísla prejdete k susednému zubu. Po návrate cez **Späť na mapu** uvidíte naposledy prezeraný zub označený v oblúku. [Mapa chrupu](https://martinfabian-pixel.github.io/zub-3d/?pohlad=mapa-chrupu) · [Detail hornej pravej trojky](https://martinfabian-pixel.github.io/zub-3d/?pohlad=mapa-chrupu&zub=13)

Medzi šiestimi kapitolami sa pohybujete zvislým posunom alebo výberom názvu kapitoly. Na mobile vodorovným ťahom otáčate model. **Voľné 3D** pozastaví príbeh a umožní otáčanie v oboch osiach aj priblíženie dvoma prstami. Z mapy sa ďalším posunom vrátite k čelnému úsmevu. Pri úvodnom aj záverečnom úsmeve je pod tlačidlom **Ukážka čistenia** na výber zubná kefka a [medzizubná kefka medzi 36 a 37](https://martinfabian-pixel.github.io/zub-3d/?pohlad=cistenie-36-37).

## Web ambulancie

Hlavná stránka po šiestej kapitole pokračuje od záverečného úsmevu k predstaveniu MUDr. Simony Fabian. Posun funguje aj opačne. Samostatný vstup `/experience/` obsahuje pôvodnú 3D prezentáciu. Informácie o ambulancii dostane prehliadač už v HTML. Pri výpadku 3D sa k nim dá prejsť aj bez načítania modelov.

Údaje upravte v [src/clinic/content.js](src/clinic/content.js). Pred ostrým spustením doplňte schválený profil, portrét s alternatívnym popisom, názov, mesto a fotografiu priestorov. Potrebné sú aj potvrdené služby a ceny, pokyny k prvej návšteve, informácie o prijímaní pacientov a poisťovniach, adresa, kontakty a ordinačné hodiny. Lokálne fotografie patria napríklad do `public/clinic-media/`, v konfigurácii sa uvádzajú ako `./clinic-media/portret.webp`. Prázdne kontakty nevytvoria tlačidlo ani odkaz na mapu.

Značka vychádza z modelu dolnej ľavej stoličky 36. [Vektorové logá, favicon a transparentný render](public/brand/) dopĺňa [stručný návod k použitiu značky](docs/CLINIC_BRAND.md).

Objednávanie je štvorkroková ukážka v pamäti prehliadača. [demo-provider.js](src/clinic/demo-provider.js) poskytuje ilustračné návštevy a časy pre jednotlivé dátumy. V `clinicContent.booking` možno doplniť `visitTypes` a rozpis `days`, napríklad `[{ weekday: 3, times: ['10:00'] }]` pre ukážkovú stredu. Kalendár začína v aktuálnom mesiaci podľa Bratislavy. Po dokončení [formulár](src/clinic/booking.js) zahodí kontaktné údaje. Reálne termíny si vyžiadajú výber systému, overené prepojenie s kalendárom a samostatný adaptér pre dostupnosť aj potvrdenie rezervácie. Samotná zmena príznaku `booking.mode` prijímanie rezervácií nezapne.

## Spustenie

Node.js 22.12+ a pnpm 10, z koreňa repozitára:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Otvorte **http://127.0.0.1:5173/**. Produkčná zostava: `pnpm build`; lokálny náhľad: `pnpm preview`. Stack zostáva Vite + Three.js r186, bez novej frameworkovej vrstvy a bez runtime CDN.

- **Hlavná stránka:** [`/`](https://martinfabian-pixel.github.io/zub-3d/).
- **Samostatný 3D príbeh:** [`/experience/`](https://martinfabian-pixel.github.io/zub-3d/experience/).
- **Schválený samostatný horný molár:** [`/prototype/`](https://martinfabian-pixel.github.io/zub-3d/prototype/).
- **Pôvodný hlavný prehliadač:** [`/legacy/`](https://martinfabian-pixel.github.io/zub-3d/legacy/).

## Dokumentácia a zdroje

[Aktuálne korunkové finále, pôvod assetu a zábery](docs/CROWN_FINALE.md).

Text, 3D model a popisky patria do jednej plochy na ľadovomodrom pozadí. Podrobné vysvetlenia otvára tlačidlo **Výučbová ukážka · poznámky**. [Snímky a kontroly](docs/SHARED_STAGE_QA.md) · [Príbeh a architektúra](docs/DENTAL_STORY.md) · [Geometria dutiny a dráha kefky](docs/PROXIMAL_SITE.md) · [Odborné zdroje a hranice ilustrácie](docs/DENTAL_STORY_SOURCES.md) · [Dolná šestka a jej export](docs/LOWER_HERO.md) · [Pôvod anatomických predlôh](docs/DENTITION_SOURCES.md) · [Licencie a atribúcia](ATTRIBUTION.md).

Geometria vychádza zo 14 odlišných anatomických modelov **University of Dundee, School of Dentistry**, pod licenciou **CC BY 4.0**. Opačné strany používajú zrkadlené predlohy s vlastnými polohami. Horné a dolné zuby majú rozdielnu pôvodnú geometriu. HDR **Studio Small 09**, Sergej Majboroda / Poly Haven: **CC0**. Kód: MIT. Bez platených assetov a služieb.

Ide o výučbovú ilustráciu, nie individuálny pacientsky sken alebo klinicky validovaný návod. Geometrická kontrola tvrdých povrchov neoveruje bezpečnosť dráhy v živých ústach: ďasná a papila nie sú zobrazené. Pred klinickým použitím má scénu posúdiť zubný lekár alebo dentálna hygienička. Materiály a mikropovrch sú vizualizačné aproximácie. Mobilné browser testy používajú emuláciu, nie fyzický iPhone.

Východiskom spoločnej scény je verzia `3f52ac5` pod tagom `backup/before-shared-stage-2026-11-04`. [Predchádzajúca vizuálna úprava](docs/VISUAL_POLISH.md) dokumentuje vznik podrobnejšieho okraja dutiny a vrstvy povlaku.
