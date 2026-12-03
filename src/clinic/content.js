// Approved practice information belongs here. Leave unpublished details empty.
export const clinicContent = {
  name: 'MUDr. Simona Fabian',
  initials: 'SF',
  designation: 'Zubná ambulancia',
  practiceName: '',
  city: '',
  profile: {
    introduction: 'Som rada, že ste tu.',
    text: 'Postupne vám tu predstavím svoju zubnú ambulanciu. Nájdete tu aj praktické informácie pred prvou návštevou.',
    photo: null, // { src: './clinic-media/portret.webp', alt: '…' }
  },
  practice: {
    text: 'Fotografie ambulancie aj informácie o tom, kde ma nájdete, pripravujem.',
    photo: null,
  },
  services: [], // [{ name, description }]
  servicesNote: 'Prehľad starostlivosti pripravujeme.',
  firstVisit: {
    text: 'Praktické informácie o prvej návšteve pripravujeme.',
    instructions: [],
  },
  prices: [], // [{ name, price }]
  pricesNote: 'Cenník pripravujeme.',
  questions: [
    { question: 'Môžem sa už objednať cez web?', answer: 'Zatiaľ si môžete vyskúšať ukážku objednávania. Po jej dokončení vám termín nevznikne.' },
    { question: 'Kde nájdem ordinačné hodiny?', answer: 'Po ich potvrdení ich zverejníme v časti Kontakt.' },
  ],
  acceptingPatients: '',
  insurers: [],
  contact: { address: '', phone: '', email: '', mapUrl: '' },
  contactNote: 'Adresu a kontakty zverejníme po ich potvrdení.',
  hours: [], // [{ days, time }]
  hoursNote: 'Ordinačné hodiny pripravujeme.',
  booking: { mode: 'demo', provider: null },
};
