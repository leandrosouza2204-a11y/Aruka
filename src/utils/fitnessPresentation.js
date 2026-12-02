const labels = {
  Avancado: "Avançado",
  Gluteos: "Glúteos",
  Intermediario: "Intermediário",
  Musculacao: "Musculação",
  Quadriceps: "Quadríceps",
};

export function fitnessLabel(value) {
  return Object.hasOwn(labels, value) ? labels[value] : value;
}
