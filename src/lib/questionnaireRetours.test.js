import { describe, it, expect } from 'vitest';
import { QUESTIONS, aQuelqueChoseAEnvoyer, messageQuestionnaire, questionnaireDejaTraite, marquerQuestionnaireTraite } from './questionnaireRetours';

const faux = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }; };

describe('chantier 249 — questionnaire après un ticket', () => {
  it('5 questions à choix, comme le mail de Vero', () => {
    expect(QUESTIONS).toHaveLength(5);
    expect(QUESTIONS[0].choix[0]).toBe('Savoir où faire mes courses le moins cher');
  });
  it('rien coché ni écrit → rien à envoyer', () => {
    expect(aQuelqueChoseAEnvoyer({}, '  ')).toBe(false);
    expect(aQuelqueChoseAEnvoyer({ scan: 0 }, '')).toBe(true);
    expect(aQuelqueChoseAEnvoyer({}, 'Top')).toBe(true);
  });
  it('message lisible : lettre + réponse, tiret pour une question sautée', () => {
    const m = messageQuestionnaire({ usage: 0, scan: 2, retour: 1 }, '  Le scan a raté mes fruits ');
    expect(m).toContain('1. Pour toi, PrixMalin sert surtout à… a) Savoir où faire mes courses le moins cher');
    expect(m).toContain("2. Faire ta liste de courses, c'était… —");
    expect(m).toContain("3. Scanner ton ticket, c'était… c) Pénible");
    expect(m).toContain('5. À tes prochaines courses, tu réutiliserais PrixMalin ? b) Peut-être');
    expect(m).toContain('6. ') ;
    expect(m.endsWith('Le scan a raté mes fruits')).toBe(true);
  });
  it('une fois répondu ou refusé, plus jamais sur ce téléphone ; sans compte, jamais', () => {
    const s = faux();
    expect(questionnaireDejaTraite('u1', s)).toBe(false);
    marquerQuestionnaireTraite('u1', 'refuse', s);
    expect(questionnaireDejaTraite('u1', s)).toBe(true);
    expect(questionnaireDejaTraite('u2', s)).toBe(false);
    expect(questionnaireDejaTraite(null, s)).toBe(true);
  });
});
