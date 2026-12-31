import { render, screen, within } from '@testing-library/react';
import uzytkownik from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, it } from 'vitest';
import { Aplikacja } from '../app/Aplikacja';
import { utworzProjekt } from '../domain/operacje';
import { utworzRepozytoriumIndexedDb } from '../infrastructure/repozytoriumIndexedDb';
import style from '../shared/style.css?raw';

const czas = '2026-12-31T10:00:00.000Z';
const kontekst = (idZdarzenia: string) => ({ czas, idZdarzenia, zrodlo: { typ: 'USER' as const, nazwa: 'Użytkownik' } });

it('przywraca projekt z archiwum z tym samym statusem i odblokowuje edycję', async () => {
  const repozytorium = utworzRepozytoriumIndexedDb(crypto.randomUUID());
  await repozytorium.dodajProjekt({ ...utworzProjekt('Odłożony', 'p1', czas), status: 'ACTIVE' }, kontekst('z1'));
  await repozytorium.zmienProjekt('p1', { rodzaj: 'archiwizacja' }, kontekst('z2'));
  render(<MemoryRouter initialEntries={['/projekty/p1']}><Aplikacja repozytorium={repozytorium} /></MemoryRouter>);
  const osoba = uzytkownik.setup();
  await osoba.click(await screen.findByRole('button', { name: 'Przywróć z archiwum' }));
  expect(await screen.findByRole('button', { name: 'Edytuj projekt' })).toBeEnabled();
  expect(screen.queryByText(/Projekt archiwalny od/)).not.toBeInTheDocument();
  expect(screen.getByText('Przywrócono projekt z archiwum')).toBeInTheDocument();
  expect((await repozytorium.pobierzProjekty())[0]).toMatchObject({ status: 'ACTIVE', zarchiwizowano: null });
});

it('pokazuje zablokowany projekt w jednym kolorze na każdym ekranie', async () => {
  const repozytorium = utworzRepozytoriumIndexedDb(crypto.randomUUID());
  await repozytorium.dodajProjekt({ ...utworzProjekt('Zator', 'p1', czas), status: 'BLOCKED' }, kontekst('z1'));
  for (const adres of ['/', '/projekty', '/projekty/p1']) {
    const widok = render(<MemoryRouter initialEntries={[adres]}><Aplikacja repozytorium={repozytorium} /></MemoryRouter>);
    const etykiety = await within(await screen.findByRole('main')).findAllByText('Zablokowany', { selector: '.etykieta-statusu' });
    for (const etykieta of etykiety) expect(etykieta).toHaveClass('status-blad');
    widok.unmount();
  }
  // Pasek i monogram kafelka na Starcie biorą kolor z tej zmiennej; „Wstrzymany” ma inny.
  const kolor = (klasa: string) => new RegExp(`\\.${klasa} \\{ --kolor-projektu: (#[0-9a-f]{6})`).exec(style)?.[1];
  expect(kolor('projekt-blocked')).toBe('#f4989f');
  expect(kolor('projekt-paused')).not.toBe(kolor('projekt-blocked'));
});
