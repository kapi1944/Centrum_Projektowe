import { utworzSynchronizacjeRepozytorium } from '../application/synchronizujRepozytorium';
import { utworzCzytnikGitHub } from './githubApi';

// Jedna instancja dla całej aplikacji: wspólna mapa trwających odczytów chroni przed podwójnym odczytem tego samego repozytorium.
export const synchronizujRepozytorium = utworzSynchronizacjeRepozytorium(utworzCzytnikGitHub());
