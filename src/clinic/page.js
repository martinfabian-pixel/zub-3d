import { clinicContent } from './content.js';
import { down, outward } from './icons.js';

const links = [
  ['o-simone', 'O Simone'], ['ambulancia', 'O ambulancii'], ['starostlivost', 'Starostlivosť'],
  ['prva-navsteva', 'Prvá návšteva'], ['cennik', 'Cenník'], ['kontakt', 'Kontakt'],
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

function visitTopic(id, headingId, heading, body) {
  return `<section class="sf-topic" id="${id}" tabindex="-1" aria-labelledby="${headingId}">
    <details class="sf-fold">
      <summary><h3 id="${headingId}">${heading}</h3></summary>
      <div class="sf-answer">${body}</div>
    </details>
  </section>`;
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
  const care = data.services.length ? dataRows(data.services, 'name', 'description') : paragraph(data.servicesNote);
  const firstVisit = [
    paragraph(data.firstVisit.text),
    data.firstVisit.instructions.length ? list(data.firstVisit.instructions) : '',
    data.acceptingPatients ? paragraph(data.acceptingPatients) : '',
    data.insurers.length ? `<h4>Zdravotné poisťovne</h4>${list(data.insurers)}` : '',
  ].join('');
  const prices = data.prices.length ? dataRows(data.prices, 'name', 'price') : paragraph(data.pricesNote);
  const questions = data.questions.map(q => `<div class="sf-question"><h4>${html(q.question)}</h4>${paragraph(q.answer)}</div>`).join('');

  return `<section id="ambulancia-web" aria-label="${html(data.designation)}">
    <section id="o-simone" tabindex="-1" class="sf-intro" aria-labelledby="sf-name">
      <div class="sf-intro-content">
        <p class="sf-signature"><img src="./brand/molar-symbol.svg" width="32" height="32" alt="" loading="lazy">${html(data.designation)}</p>
        <h2 id="sf-name" class="sf-name">${renderDoctorName(data.name)}</h2>
        <p class="sf-lead">${html(data.profile.introduction)}</p>
        ${data.profile.text ? paragraph(data.profile.text) : ''}
        <header class="sf-header">
          <div class="sf-header-actions">
            <details class="sf-dropdown">
              <summary>Obsah ${down}</summary>
              <nav aria-label="Sekcie ambulancie">${navLinks()}</nav>
            </details>
            <a class="sf-cta" href="#objednanie">Objednať sa</a>
          </div>
        </header>
      </div>
    </section>

    <section id="ambulancia" tabindex="-1" class="sf-practice sf-shell" aria-labelledby="sf-practice-title">
      <div class="sf-section-copy">
        <h2 class="sf-title" id="sf-practice-title">${html(practice)}</h2>
        ${paragraph(data.practice.text)}
      </div>
      <div class="sf-topics">
        ${visitTopic('starostlivost', 'sf-care-title', 'Starostlivosť', care)}
        ${visitTopic('prva-navsteva', 'sf-first-visit-title', 'Prvá návšteva', firstVisit)}
        ${visitTopic('cennik', 'sf-prices-title', 'Cenník', prices)}
        ${questions ? visitTopic('otazky', 'sf-questions-title', 'Časté otázky', questions) : ''}
      </div>
    </section>

    <section id="objednanie" tabindex="-1" class="sf-booking sf-shell" aria-labelledby="sf-booking-title">
      <div class="sf-section-copy">
        <h2 class="sf-title" id="sf-booking-title">Objednať sa</h2>
        <p data-booking-notice>Ukážka objednávania. Termín sa neodošle a rezervácia nevznikne.</p>
      </div>
      <div data-booking-demo></div>
      <noscript><p>Na prejdenie ukážky zapnite JavaScript.</p></noscript>
    </section>

    <footer id="kontakt" tabindex="-1" class="sf-contact sf-shell" aria-labelledby="sf-contact-title">
      <div class="sf-contact-body">
        <h2 class="sf-title" id="sf-contact-title">Kontakt</h2>
        <div class="sf-contact-grid">
          <div><h3>${html(data.practiceName || 'Kde ma nájdete')}</h3>${renderContact(data)}</div>
          <div><h3>Ordinačné hodiny</h3>${data.hours.length ? dataRows(data.hours, 'days', 'time') : paragraph(data.hoursNote)}</div>
        </div>
      </div>
      <div class="sf-colophon">
        <a class="sf-wordmark" href="#o-simone" aria-label="${html(data.name)} – O Simone"><img src="./brand/molar-logo.svg" width="238" height="56" loading="lazy" alt=""></a>
        <a href="./story-assets/credits.txt">3D modely · University of Dundee · CC BY 4.0 ${outward}</a>
      </div>
    </footer>
  </section>`;
}
