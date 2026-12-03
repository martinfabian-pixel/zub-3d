import { clinicContent } from './content.js';
import { down, outward } from './icons.js';

const links = [
  ['o-simone', 'O Simone'], ['ambulancia', 'Ambulancia'], ['starostlivost', 'Starostlivosť'],
  ['cennik', 'Cenník'], ['kontakt', 'Kontakt'],
];

const entity = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const html = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => entity[char]);
const navLinks = () => links.map(([id, label]) => `<a href="#${id}">${label}</a>`).join('');
const paragraph = (value) => `<p>${html(value)}</p>`;
const list = (items) => `<ul>${items.map((item) => `<li>${html(item)}</li>`).join('')}</ul>`;

export function renderDoctorName(name) {
  const [title, ...givenAndFamilyName] = name.trim().split(/\s+/);
  if (!givenAndFamilyName.length) return html(name);
  return `<span class="sf-name-title">${html(title)}</span> ${html(givenAndFamilyName.join(' '))}`;
}

function photo(image, placeholder, className) {
  if (!image?.src) return `<div class="sf-photo ${className}" aria-hidden="true">${placeholder}</div>`;
  return `<div class="sf-photo ${className}"><img src="${html(image.src)}" alt="${html(image.alt)}" loading="lazy" decoding="async"></div>`;
}

function dataRows(items, headingKey, valueKey) {
  return `<dl class="sf-data">${items.map((item) => `<div><dt>${html(item[headingKey])}</dt><dd>${html(item[valueKey])}</dd></div>`).join('')}</dl>`;
}

function renderContact(data) {
  const { address, phone, email, mapUrl } = data.contact;
  const location = [address, data.city].filter(Boolean).join(', ');
  const contactLines = [
    location && paragraph(location),
    phone && `<a href="tel:${html(phone.replace(/[^\d+]/g, ''))}">${html(phone)}</a>`,
    email && `<a href="mailto:${html(email)}">${html(email)}</a>`,
    location && /^https?:\/\//i.test(mapUrl) && `<a href="${html(mapUrl)}">Zobraziť na mape ${outward}</a>`,
  ].filter(Boolean);
  return contactLines.length ? `<address>${contactLines.join('')}</address>` : paragraph(data.contactNote);
}

export function renderClinic(data = clinicContent) {
  const practice = data.practiceName || 'O ambulancii';
  return `<section id="ambulancia-web" aria-label="${html(data.designation)}">
    <div class="clinic-backdrop" inert aria-hidden="true"></div>
    <header class="sf-header">
      <div class="sf-shell sf-header-inner">
        <a class="sf-wordmark" href="#o-simone" aria-label="${html(data.name)} – O Simone">
          <picture>
            <source media="(max-width: 25rem)" srcset="./brand/molar-symbol.svg" width="64" height="64">
            <source media="(max-width: 43rem)" srcset="./brand/molar-compact.svg" width="156" height="44">
            <img src="./brand/molar-logo.svg" width="238" height="56" alt="" loading="lazy">
          </picture>
        </a>
        <nav class="sf-nav-desktop" aria-label="Sekcie ambulancie">${navLinks()}</nav>
        <div class="sf-header-actions">
          <details class="sf-dropdown">
            <summary>Menu <span class="sf-menu-icon" aria-hidden="true"></span></summary>
            <nav aria-label="Sekcie ambulancie na mobile">${navLinks()}</nav>
          </details>
          <a class="sf-cta" href="#objednanie">Objednať sa</a>
        </div>
      </div>
    </header>

    <section id="o-simone" tabindex="-1" class="sf-intro" aria-labelledby="sf-name">
      <div class="sf-shell sf-split">
        <div class="sf-bio">
          <p class="sf-kicker">O Simone</p>
          <h2 id="sf-name" class="sf-name">${renderDoctorName(data.name)}</h2>
          <p class="sf-lead">${html(data.profile.introduction)}</p>
          ${paragraph(data.profile.text)}
          <a class="sf-text-link" href="#prva-navsteva">Informácie o prvej návšteve ${down}</a>
        </div>
        ${photo(data.profile.photo, '', 'sf-portrait')}
      </div>
    </section>

    <section id="ambulancia" tabindex="-1" class="sf-practice" aria-labelledby="sf-practice-title">
      <div class="sf-shell sf-split">
        ${photo(data.practice.photo, '<span class="sf-room-arch"></span>', 'sf-room')}
        <div>
          <h2 class="sf-title" id="sf-practice-title">${html(practice)}</h2>
          ${paragraph(data.practice.text)}
          <a class="sf-text-link" href="#kontakt">Kontaktné informácie ${down}</a>
        </div>
      </div>
    </section>

    <div class="sf-shell sf-guide">
      <section id="starostlivost" tabindex="-1" class="sf-detail" aria-labelledby="sf-care-title">
        <h2 class="sf-title" id="sf-care-title">Starostlivosť</h2>
        <div>${data.services.length ? dataRows(data.services, 'name', 'description') : paragraph(data.servicesNote)}</div>
      </section>
      <section id="prva-navsteva" tabindex="-1" class="sf-detail" aria-labelledby="sf-first-visit-title">
        <h2 class="sf-title" id="sf-first-visit-title">Prvá návšteva</h2>
        <div>${paragraph(data.firstVisit.text)}
          ${data.firstVisit.instructions.length ? list(data.firstVisit.instructions) : ''}
          ${data.acceptingPatients ? paragraph(data.acceptingPatients) : ''}
          ${data.insurers.length ? `<h3>Zdravotné poisťovne</h3>${list(data.insurers)}` : ''}
        </div>
      </section>
      <section id="cennik" tabindex="-1" class="sf-detail" aria-labelledby="sf-prices-title">
        <h2 class="sf-title" id="sf-prices-title">Cenník</h2>
        <div>${data.prices.length ? dataRows(data.prices, 'name', 'price') : paragraph(data.pricesNote)}</div>
      </section>
      ${data.questions.length ? `<section id="otazky" tabindex="-1" class="sf-detail" aria-labelledby="sf-questions-title">
        <h2 class="sf-title" id="sf-questions-title">Časté otázky</h2>
        <div class="sf-faq">${data.questions.map((q) => `<details><summary>${html(q.question)}</summary>${paragraph(q.answer)}</details>`).join('')}</div>
      </section>` : ''}
    </div>

    <section id="objednanie" tabindex="-1" class="sf-booking" aria-labelledby="sf-booking-title">
      <div class="sf-shell sf-booking-inner">
        <div class="sf-booking-heading">
          <h2 class="sf-title" id="sf-booking-title">Objednať sa</h2>
          <p data-booking-notice>Ukážka objednávania. Termín sa neodošle a rezervácia nevznikne.</p>
        </div>
        <div data-booking-demo></div>
        <noscript><p>Na prejdenie ukážky zapnite JavaScript.</p></noscript>
      </div>
    </section>

    <footer id="kontakt" tabindex="-1" class="sf-contact" aria-labelledby="sf-contact-title">
      <div class="sf-shell">
        <h2 class="sf-title" id="sf-contact-title">Kontakt</h2>
        <div class="sf-contact-grid">
          <div><h3>${html(data.practiceName || 'Kde nás nájdete')}</h3>${renderContact(data)}</div>
          <div><h3>Ordinačné hodiny</h3>${data.hours.length ? dataRows(data.hours, 'days', 'time') : paragraph(data.hoursNote)}</div>
        </div>
        <div class="sf-colophon"><img src="./brand/molar-logo-light.svg" width="238" height="56" loading="lazy" alt="${html(data.name)}"><a href="./story-assets/credits.txt">3D modely · University of Dundee · CC BY 4.0 ${outward}</a></div>
      </div>
    </footer>
  </section>`;
}
