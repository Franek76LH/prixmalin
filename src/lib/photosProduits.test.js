import { describe, it, expect } from 'vitest';
import { cloudinaryFetch } from './photosProduits';

// Constat du 08/12 : vignettes « Spaghetti » / « Spaghettoni » blanches. La
// photo d'un paquet couché (200 x 55) était posée dans un carré blanc de
// 160 x 160, lui-même réduit dans un cadre large : il n'en restait qu'un trait.
describe('cloudinaryFetch', () => {
  const photo = 'https://images.openfoodfacts.org/images/products/1/front_fr.1.400.jpg';
  it('vignette du catalogue : proportions gardées, pas de marge blanche ajoutée', () => {
    const url = cloudinaryFetch(photo, 'vignette');
    expect(url).toContain('c_limit');
    expect(url).not.toContain('c_pad');
    expect(url).toContain(encodeURIComponent(photo));
  });
  it('les petites pastilles carrées et la fiche ne changent pas', () => {
    expect(cloudinaryFetch(photo, 'thumb')).toContain('f_auto,q_auto,w_160,h_160,c_pad,b_white');
    expect(cloudinaryFetch(photo, 'large')).toContain('f_auto,q_auto,w_600,c_pad,b_white');
    expect(cloudinaryFetch(photo, 'inconnue')).toContain('w_160,h_160');
    expect(cloudinaryFetch(null, 'vignette')).toBeNull();
  });
});
