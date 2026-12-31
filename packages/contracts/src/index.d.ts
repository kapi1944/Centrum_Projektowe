export interface StanHuba {
  status: 'ok';
  version: string;
  timestamp: string;
}

export type KodBleduLokalnego = 'NIEPOPRAWNA_SCIEZKA' | 'NIE_ISTNIEJE' | 'NIE_REPOZYTORIUM' | 'GIT_NIEDOSTEPNY' | 'BLAD_ODCZYTU';

// Odczyt tylko do odczytu: Hub nie pobiera danych z sieci i nie zwraca nazw plików ani treści zmian.
export interface OdczytLokalnegoRepozytorium {
  status: 'ODCZYTANO';
  sciezka: string;
  galaz: string | null;
  commitSha: string | null;
  zmiany: number;
  nieSledzone: number;
  upstream: string | null;
  doPrzodu: number | null;
  zaZdalnym: number | null;
  zdalnyUrl: string | null;
  czas: string;
}

export interface BladLokalnegoRepozytorium {
  status: 'BLAD';
  kod: KodBleduLokalnego;
  komunikat: string;
}

export type StanLokalnegoRepozytorium = OdczytLokalnegoRepozytorium | BladLokalnegoRepozytorium;

export interface PolaczenieZrodla {
  contractVersion: 1;
  idempotencyKey: string;
  providerId: string;
  connectionId: string;
  resourceType: string;
  externalId: string;
  url?: string;
  externalRevision?: string;
  sourceId?: string;
}

export interface KopertaIntegracji {
  contractVersion: 1;
  idempotencyKey: string;
  envelopeId: string;
  providerId: string;
  connectionId: string;
  direction: 'INBOUND' | 'OUTBOUND';
  sourceLink: PolaczenieZrodla;
  occurredAt: string;
  payloadSchemaVersion: string;
  payload: unknown;
  correlationId?: string;
  causationId?: string;
}

export type WynikWysylkiIntegracji =
  | { status: 'DELIVERED'; externalId: string; externalRevision?: string }
  | { status: 'RETRY_WAIT' | 'REJECTED' | 'UNKNOWN'; reason: string };

export interface WpisKolejkiIntegracji {
  contractVersion: 1;
  idempotencyKey: string;
  id: string;
  envelope: KopertaIntegracji;
  changeSetId?: string;
  status: 'PENDING' | 'IN_FLIGHT' | 'DELIVERED' | 'RETRY_WAIT' | 'REJECTED' | 'UNKNOWN';
  attempts: number;
  createdAt: string;
  nextAttemptAt?: string;
  lastError?: string;
  receipt?: Extract<WynikWysylkiIntegracji, { status: 'DELIVERED' }>;
}

// Automatyczne kopie: Hub zapisuje pełny eksport aplikacji w prywatnym katalogu użytkownika, poza repozytorium.
export interface OpisKopiiLokalnej {
  nazwa: string;
  zapisano: string;
  rozmiar: number;
}
export type WynikKopiiLokalnej =
  | { status: 'ZAPISANO' | 'BEZ_ZMIAN'; kopia: OpisKopiiLokalnej; katalog: string }
  | { status: 'BLAD'; komunikat: string };
export type ListaKopiiLokalnych =
  | { status: 'ODCZYTANO'; kopie: OpisKopiiLokalnej[]; katalog: string }
  | { status: 'BLAD'; komunikat: string };

// Skan wskazanych katalogów w poszukiwaniu repozytoriów Git. Tylko odczyt, bez sieci.
export interface ZnalezioneRepozytorium {
  sciezka: string;
  folder: string;
  rodzaj: 'REPOZYTORIUM' | 'WORKTREE';
  zdalnyUrl: string | null;
  glownaGalaz: string | null;
  galaz: string | null;
  commitSha: string | null;
  ostatniCommit: string | null;
  zmiany: number;
  nieSledzone: number;
  technologie: string[];
  dokumentacja: string[];
}
export interface WynikSkanu {
  status: 'ODCZYTANO';
  repozytoria: ZnalezioneRepozytorium[];
  ostrzezenia: string[];
}
