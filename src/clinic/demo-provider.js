// All options are illustrative. This provider never looks up or reserves a slot.
const visitTypes = [
  { id: 'uvodna', label: 'Úvodná návšteva' },
  { id: 'nasledna', label: 'Následná návšteva' },
];

const days = [
  { id: 'pondelok', label: 'Pondelok', times: ['09:00', '11:30'] },
  { id: 'streda', label: 'Streda', times: ['10:00', '14:00'] },
  { id: 'piatok', label: 'Piatok', times: ['08:30', '12:00'] },
];

export function getDemoOptions(config) {
  if (config?.mode !== 'demo' || config.provider) return null;
  return {
    visitTypes: config.visitTypes ?? visitTypes,
    days: config.days ?? days,
  };
}
