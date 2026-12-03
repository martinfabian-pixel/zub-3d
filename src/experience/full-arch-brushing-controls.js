import './full-arch-brushing-controls.css';

const captions = {
  upper: ['Vonkajšie plochy · horný rad', 'Štetinky nakloňte asi 45° k ďasnám a robte jemné krátke ťahy.'],
  lower: ['Vonkajšie plochy · dolný rad', 'Sklon kefky obráťte smerom k dolným ďasnám. Pokračujte krátkymi ťahmi.'],
  chewing: ['Žuvacie plochy', 'Štetinky priložte na žuvaciu plochu a kefkou pohybujte krátko tam a späť.'],
  inner: ['Vnútorné plochy predných zubov', 'Kefku držte zvislo a robte krátke ťahy hore a dole.'],
};

export function createFullArchBrushingControls({ stage, signal, onToggle, onNext, onInterdental, onRetryInterdental }) {
  const doc = stage.ownerDocument;
  const container = doc.createElement('div');
  container.className = 'full-arch-brushing';
  container.hidden = true;
  container.innerHTML = `
    <div class="full-arch-brushing-copy" hidden>
      <h2>Čistenie chrupu.</h2>
      <div class="full-arch-brushing-caption" aria-live="polite">
        <strong></strong>
        <p></p>
      </div>
    </div>
    <div class="full-arch-brushing-actions">
      <button type="button" class="primary-button full-arch-brushing-toggle" aria-expanded="false" aria-controls="brush-choices">Ukážka čistenia</button>
      <button type="button" class="outline-button full-arch-brushing-next" hidden>Ďalší záber</button>
    </div>
    <div id="brush-choices" class="full-arch-brushing-choices" role="group" aria-label="Výber kefky" hidden>
      <button type="button" class="outline-button full-arch-brushing-regular">Zubná kefka</button>
      <button type="button" class="outline-button full-arch-brushing-interdental">Medzizubná kefka</button>
    </div>
    <a class="full-arch-brushing-source" href="https://www.mouthhealthy.org/all-topics-a-z/brushing-your-teeth" target="_blank" rel="noopener" hidden>Technika podľa ADA <svg class="journey-link-icon" width="12" height="12" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 12l8-8M4 4h8v8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></a>`;
  stage.querySelector('.journey-copy').append(container);
  const copy = container.querySelector('.full-arch-brushing-copy');
  const label = copy.querySelector('strong');
  const caption = copy.querySelector('p');
  const toggle = container.querySelector('.full-arch-brushing-toggle');
  const next = container.querySelector('.full-arch-brushing-next');
  const choices = container.querySelector('.full-arch-brushing-choices');
  const regular = choices.querySelector('.full-arch-brushing-regular');
  const interdental = choices.querySelector('.full-arch-brushing-interdental');
  const source = container.querySelector('.full-arch-brushing-source');
  let active = false;
  let loadingFailed = false;
  let phase;
  let done = false;

  function showChoices(open) {
    choices.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.addEventListener('click', () => {
    if (active) onToggle();
    else showChoices(choices.hidden);
  }, { signal });
  next.addEventListener('click', onNext, { signal });
  regular.addEventListener('click', () => {
    showChoices(false);
    toggle.focus({preventScroll:true});
    onToggle();
  }, { signal });
  interdental.addEventListener('click', async () => {
    if (loadingFailed) {
      interdental.disabled = true;
      const loaded = await onRetryInterdental();
      if (!loaded || choices.hidden || container.hidden || signal.aborted) return;
    }
    showChoices(false);
    onInterdental();
  }, { signal });
  doc.addEventListener('pointerdown', event => {
    if (!choices.hidden && !container.contains(event.target)) showChoices(false);
  }, { signal });
  container.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || choices.hidden) return;
    event.preventDefault();
    showChoices(false);
    toggle.focus({preventScroll:true});
  }, { signal });

  return {
    update({ visible, demo, interdentalReady = true, interdentalFailed = false }) {
      const running = Boolean(demo);
      container.hidden = !visible && !running;
      if ((!visible || running) && !choices.hidden) showChoices(false);
      loadingFailed = interdentalFailed;
      const unavailable = !interdentalReady && !interdentalFailed;
      if (interdental.disabled !== unavailable) interdental.disabled = unavailable;
      const name = interdentalFailed ? 'Znova načítať medzizubnú kefku' : unavailable ? 'Načítava sa medzizubná kefka…' : 'Medzizubná kefka';
      if (interdental.textContent !== name) interdental.textContent = name;
      if (running !== active) {
        active = running;
        stage.toggleAttribute('data-full-brushing', active);
        copy.hidden = next.hidden = source.hidden = !active;
        toggle.textContent = active ? 'Ukončiť ukážku' : 'Ukážka čistenia';
        if (active) toggle.removeAttribute('aria-expanded');
        else toggle.setAttribute('aria-expanded', 'false');
      }
      if (!running) return;
      if (phase !== demo.phase) {
        phase = demo.phase;
        [label.textContent, caption.textContent] = captions[phase] ?? captions.upper;
      }
      const canReplay = demo.done || demo.phase === 'inner';
      if (done !== canReplay) {
        done = canReplay;
        next.textContent = done ? 'Zopakovať' : 'Ďalší záber';
      }
    },
    focus() { if (!container.hidden) toggle.focus({preventScroll:true}); },
    dispose() {
      stage.removeAttribute('data-full-brushing');
      container.remove();
    },
  };
}
