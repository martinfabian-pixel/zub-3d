import { getDemoOptions } from './demo-provider.js';
import './booking.css';

const steps = ['Návšteva', 'Termín', 'Kontakt', 'Prehľad'];

function radioOptions(container, name, options) {
  const choices = options.map(({ id, label }) => {
    const choice = document.createElement('label');
    choice.className = 'booking-choice';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.value = id;
    const caption = document.createElement('span');
    caption.textContent = label;
    choice.append(input, caption);
    return choice;
  });
  container.replaceChildren(...choices);
}

export function initBooking(root, config) {
  if (!root || root.children.length) return;
  const options = getDemoOptions(config);
  if (!options) {
    root.textContent = 'Objednávanie pripravujeme.';
    return;
  }

  function start(focusHeading) {
    root.innerHTML = `
      <form class="booking-form" novalidate autocomplete="off" aria-label="Ukážka objednávania">
        <ol class="booking-progress" aria-label="Kroky objednávania">
          ${steps.map(label => `<li>${label}</li>`).join('')}
        </ol>
        <section class="booking-step">
          <h3 tabindex="-1">Typ návštevy</h3>
          <p>Vyberte ukážkovú možnosť. Tieto príklady slúžia na vyskúšanie formulára.</p>
          <fieldset>
            <legend class="booking-sr">Ukážkový typ návštevy</legend>
            <div class="booking-options" data-visits></div>
          </fieldset>
        </section>
        <section class="booking-step" hidden>
          <h3 tabindex="-1">Deň a čas</h3>
          <p>Dni a časy sú ilustračné.</p>
          <fieldset>
            <legend>Deň návštevy</legend>
            <div class="booking-options booking-slots" data-days></div>
          </fieldset>
          <fieldset data-time-group hidden>
            <legend>Čas návštevy</legend>
            <div class="booking-options booking-slots" data-times></div>
          </fieldset>
        </section>
        <section class="booking-step" hidden>
          <h3 tabindex="-1">Kontaktné údaje</h3>
          <p>Na vyskúšanie stačí vymyslené meno a e-mail.</p>
          <div class="booking-fields">
            <label>Meno a priezvisko
              <input data-person type="text" required maxlength="120" autocomplete="off">
            </label>
            <label>E-mail
              <input data-email type="email" required maxlength="254" inputmode="email" autocapitalize="none" spellcheck="false" autocomplete="off">
            </label>
          </div>
        </section>
        <section class="booking-step" hidden>
          <h3 tabindex="-1">Rekapitulácia ukážky</h3>
          <dl class="booking-review">
            <div><dt>Typ návštevy</dt><dd data-review="visit"></dd></div>
            <div><dt>Ilustračný termín</dt><dd data-review="slot"></dd></div>
            <div><dt>Meno a priezvisko</dt><dd data-review="name"></dd></div>
            <div><dt>E-mail</dt><dd data-review="email"></dd></div>
          </dl>
        </section>
        <p id="booking-error" role="alert" class="booking-error"></p>
        <div class="booking-actions">
          <button type="button" class="booking-back" hidden>Späť</button>
          <button type="submit" class="booking-next">Pokračovať</button>
        </div>
      </form>`;

    const form = root.querySelector('form');
    const notice = root.closest('section')?.querySelector('[data-booking-notice]');
    if (notice) {
      notice.id ||= 'booking-notice';
      form.setAttribute('aria-describedby', notice.id);
    }
    const find = (selector) => form.querySelector(selector);
    const panels = [...form.querySelectorAll('.booking-step')];
    const progress = [...form.querySelectorAll('.booking-progress li')];
    const error = find('.booking-error');
    const nameInput = find('[data-person]');
    const emailInput = find('[data-email]');
    const back = find('.booking-back');
    const next = find('.booking-next');
    let active = 0;
    let invalidField = null;
    const selected = (group) => find(`input[name="${group}"]:checked`)?.value;
    const chosenVisit = () => options.visitTypes.find(item => item.id === selected('booking-visit'));
    const chosenDay = () => options.days.find(item => item.id === selected('booking-day'));

    radioOptions(find('[data-visits]'), 'booking-visit', options.visitTypes);
    radioOptions(find('[data-days]'), 'booking-day', options.days);

    function clearError() {
      error.textContent = '';
      invalidField?.removeAttribute('aria-invalid');
      invalidField?.removeAttribute('aria-describedby');
      invalidField = null;
    }

    function report(field, text) {
      clearError();
      invalidField = field;
      error.textContent = text;
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', error.id);
      field.focus();
    }

    function showStep(index, focus = true) {
      active = index;
      clearError();
      panels.forEach((panel, i) => { panel.hidden = i !== index; });
      progress.forEach((item, i) => {
        if (i === index) item.setAttribute('aria-current', 'step');
        else item.removeAttribute('aria-current');
        item.classList.toggle('is-complete', i < index);
      });
      back.hidden = index === 0;
      next.textContent = index === 3 ? 'Dokončiť ukážku' : 'Pokračovať';
      if (focus) panels[index].querySelector('h3').focus();
    }

    form.addEventListener('change', (event) => {
      if (invalidField?.name && event.target.name === invalidField.name) clearError();
      if (event.target.name !== 'booking-day') return;
      clearError();
      const slots = chosenDay().times.map(time => ({ id: time, label: time }));
      radioOptions(find('[data-times]'), 'booking-time', slots);
      find('[data-time-group]').hidden = false;
    });
    form.addEventListener('input', (event) => {
      if (event.target === invalidField) clearError();
    });
    back.addEventListener('click', () => showStep(active - 1));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (active === 0 && !chosenVisit()) {
        return report(find('[data-visits] input'), 'Vyberte typ návštevy.');
      }
      if (active === 1 && !chosenDay()) {
        return report(find('[data-days] input'), 'Vyberte ilustračný deň návštevy.');
      }
      if (active === 1 && !selected('booking-time')) {
        return report(find('[data-times] input'), 'Vyberte ilustračný čas návštevy.');
      }
      if (active === 2) {
        if (!nameInput.value.trim()) return report(nameInput, 'Doplňte meno a priezvisko.');
        if (!emailInput.validity.valid) return report(emailInput, 'Zadajte e-mail v tvare meno@priklad.sk.');
        find('[data-review="visit"]').textContent = chosenVisit().label;
        find('[data-review="slot"]').textContent = `${chosenDay().label} o ${selected('booking-time')}`;
        find('[data-review="name"]').textContent = nameInput.value.trim();
        find('[data-review="email"]').textContent = emailInput.value.trim();
      }
      if (active < 3) return showStep(active + 1);
      form.reset();
      form.querySelectorAll('[data-review]').forEach(item => { item.textContent = ''; });
      root.innerHTML = `<div class="booking-done">
        <h3 tabindex="-1">Ukážka je dokončená</h3>
        <p>Údaje sa neodoslali a rezervácia nevznikla.</p>
        <button type="button" class="booking-back">Zopakovať ukážku</button>
      </div>`;
      root.querySelector('h3').focus();
      root.querySelector('button').addEventListener('click', () => start(true), { once: true });
    });
    showStep(0, focusHeading);
  }
  start(false);
}
