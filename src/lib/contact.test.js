import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { ADRESSE_CONTACT, LIEN_CONTACT } from './contact';

describe('chantier 245 — adresse de contact PrixMalin', () => {
  it('lien mailto vers prixmalin.app@gmail.com avec l\'objet « PrixMalin — mon avis »', () => {
    expect(ADRESSE_CONTACT).toBe('prixmalin.app@gmail.com');
    expect(LIEN_CONTACT.startsWith('mailto:prixmalin.app@gmail.com?subject=')).toBe(true);
    expect(decodeURIComponent(LIEN_CONTACT.split('subject=')[1])).toBe('PrixMalin — mon avis');
  });

  it('l\'adresse personnelle n\'est plus dans le code de l\'app ; le compte de François est reconnu par son identifiant', () => {
    const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
    // Aucune adresse gmail personnelle dans le code envoyé aux navigateurs.
    expect(app.match(/[\w.+-]+@gmail\.com/g)).toBeNull();
    expect(app).not.toContain('user?.email ===');
    expect(app).toContain("const estFrancois = session?.user?.id === '45bbebbd-c95c-4fda-8206-b6938505cbdd';");
  });

  it('le message d\'inscription parle toujours de l\'expéditeur Supabase', () => {
    const app = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
    expect(app).toContain('noreply@mail.app.supabase.io');
  });
});
