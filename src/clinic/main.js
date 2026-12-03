import { initClinicBridge } from './bridge.js';
import { initClinicNavigation } from './navigation.js';
import { initBooking } from './booking.js';
import { clinicContent } from './content.js';

const bridge = initClinicBridge();
initClinicNavigation();
initBooking(document.querySelector('[data-booking-demo]'), clinicContent.booking);

// Keep the document and its appointment demo usable if the 3D bundle fails.
import('../experience/main.js').catch(() => {
  document.body.removeAttribute('data-journey-loading');
  const status = document.getElementById('journey-status');
  status.hidden = false;
  status.classList.add('error');
  status.setAttribute('role', 'alert');
  document.getElementById('journey-message').textContent = '3D príbeh sa nepodarilo načítať.';
  const retry = document.getElementById('journey-retry');
  retry.hidden = false;
  retry.addEventListener('click', () => location.reload(), {once: true});
  bridge.showFallback();
});
