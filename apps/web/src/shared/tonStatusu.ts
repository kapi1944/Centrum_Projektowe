import type { Projekt } from '../domain/modele';

/** Jeden kolor statusu projektu na wszystkich ekranach. */
export function tonStatusuProjektu(projekt: Pick<Projekt, 'status' | 'zarchiwizowano'>) {
  if (projekt.zarchiwizowano) return 'neutralny';
  return projekt.status === 'ACTIVE' ? 'sukces' : projekt.status === 'BLOCKED' ? 'blad' : projekt.status === 'PAUSED' ? 'ostrzezenie' : 'akcent';
}
