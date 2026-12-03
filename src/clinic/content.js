// Approved practice information belongs here. Leave unpublished details empty.
export const clinicContent = {
  name: 'MUDr. Simona Fabian',
  designation: 'Zubná ambulancia',
  practiceName: '',
  city: '',
  profile: {
    introduction: 'Som rada, že ste tu.',
    text: '',
  },
  practice: {
    text: 'Pripravujem pre vás podrobnosti o starostlivosti, cenách aj o tom, ako bude prebiehať prvá návšteva.',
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
  contactNote: 'Adresu a kontakt zverejním po ich potvrdení.',
  hours: [], // [{ days, time }]
  hoursNote: 'Ordinačné hodiny pripravujeme.',
  booking: { mode: 'demo', provider: null },
};
