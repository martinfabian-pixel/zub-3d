// Approved practice information belongs here. Leave unpublished details empty.
export const clinicContent = {
  name: 'MUDr. Simona Fabian',
  initials: 'SF',
  designation: 'Zubná ambulancia',
  practiceName: '',
  city: '',
  profile: {
    introduction: 'Vitajte na stránke mojej zubnej ambulancie.',
    text: 'V príbehu o zuboch si môžete sami otočiť model a nazrieť pod povrch skloviny. Na tomto mieste nájdete informácie o ambulancii a o tom, ako sa pripraviť na návštevu.',
    photo: null, // { src: './clinic-media/portret.webp', alt: '…' }
  },
  practice: {
    text: 'Pripravujeme predstavenie ambulancie. Postupne tu pribudnú fotografie priestorov a informácie o tom, kde nás nájdete.',
    photo: null,
  },
  services: [], // [{ name, description }]
  firstVisit: {
    text: 'Praktické informácie o prvej návšteve pripravujeme.',
    instructions: [],
  },
  prices: [], // [{ name, price }]
  questions: [
    { question: 'Môžem sa už objednať cez web?', answer: 'Zatiaľ si môžete vyskúšať ukážku objednávania. Po jej dokončení vám termín nevznikne.' },
    { question: 'Kde nájdem ordinačné hodiny?', answer: 'Po ich potvrdení ich zverejníme v časti Kontakt.' },
  ],
  acceptingPatients: '',
  insurers: [],
  contact: { address: '', phone: '', email: '', mapUrl: '' },
  hours: [], // [{ days, time }]
  booking: { mode: 'demo', provider: null },
};
