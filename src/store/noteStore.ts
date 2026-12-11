import { create } from "zustand";
import axios from "../configs/axios";
import {
  e2eActive,
  collectionName,
  openCollectionNames,
  openNote,
  runKeyTasks,
  openNotes,
  sealNewCollectionName,
  sealRenamedCollection,
  prepareNotes,
  sealCreate,
  sealUpdate,
  withE2E,
} from "../utils/vaultItems";
import i18n from "../i18n";

const t = i18n.getFixedT(null, "items");

export interface NoteContent {
  mainContent: string;
  customFields: Array<{
    label: string;
    value: string;
  }>;
  decryptionFailed?: boolean;
  /** Not openable yet: the collection key is still to be handed over by an owner or admin. */
  awaitingKey?: boolean;
}

export interface Note {
  id: number;
  title: string;
  content: NoteContent | Record<string, any>;
  comment?: string;
  category:
    | "note"
    | "password"
    | "login"
    | "command"
    | "ssh"
    | "db"
    | "address"
    | "card"
    | "other";
  project?: string;
  tags?: string[];
  isFavorite: boolean;
  /** Encrypted in the browser (end-to-end); opened by utils/vaultItems. */
  e2e?: boolean;
  e2eId?: string | null;
  itemKey?: string | null;
  encData?: string | null;
  userId: number;
  /** The company that owns this item; null or missing for a personal one. */
  companyId?: number | null;
  /** Client only: this new item goes into a company's collection (never sent). */
  work?: boolean;
  createdAt: string;
  updatedAt: string;
  isOwner?: boolean;
  isShared?: boolean;
  sharedByName?: string;
  permission?: "owner" | "view" | "edit";
  collectionId?: number | null;
  collection?: { id: number; name: string; companyId?: number | null } | null;
  collections?: { id: number; name: string; companyId?: number | null }[];
  passwordHealth?: {
    weak: boolean;
    reused: boolean;
    stale: boolean;
    // Times the password appears in known leaks; 0 or missing when not seen.
    breached?: number;
  };
}

// One item for POST /api/notes/import. Collections are given by name and created if missing.
export type ImportedNote = Omit<Partial<Note>, "collections"> & {
  collections?: string[];
};

export interface CollectionItem {
  id: number;
  name: string;
  isOwner: boolean;
  permission: "owner" | "view" | "edit";
  noteCount: number;
  companyId?: number | null;
  /** A company vault this person manages (ADR-002). */
  manages?: boolean;
}

export interface NoteShare {
  id: number;
  noteId: number;
  sharedByUserId: number;
  sharedWithUserId: number;
  permission: "view" | "edit";
  expiresAt?: string | null;
  createdAt: string;
  sharedWith?: {
    id: number;
    username: string;
    email: string;
    fullName?: string;
  };
}

interface NoteStore {
  notes: Note[];
  loading: boolean;
  error: string | null;
  selectedCategory: string;
  searchQuery: string;
  projects: string[];

  fetchNotes: (filters?: {
    category?: string;
    project?: string;
    tag?: string;
    search?: string;
    isFavorite?: boolean;
    sharedOnly?: boolean;
    trash?: boolean;
    collectionId?: number;
    companyId?: number;
  }) => Promise<void>;
  getNote: (id: number) => Promise<Note>;
  /**
   * Items in the list still waiting for their key: fetched and opened again,
   * quietly (no loading state). Returns how many open now.
   */
  recheckAwaitingKeys: () => Promise<number>;
  createNote: (note: Partial<Note>) => Promise<Note>;
  updateNote: (id: number, note: Partial<Note>) => Promise<Note>;
  deleteNote: (id: number) => Promise<void>;
  restoreNote: (id: number) => Promise<void>;
  searchUsers: (
    query: string,
    companyId?: number
  ) => Promise<
    { id: number; username: string; email: string; fullName?: string }[]
  >;
  toggleFavorite: (id: number) => Promise<void>;
  getNoteStats: () => Promise<any>;
  shareNote: (
    noteId: number,
    identifier: string | string[],
    permission?: "view" | "edit",
    expiresIn?: string
  ) => Promise<{ shared: NoteShare[]; failed: { identifier: string; message: string }[] }>;
  getNoteShares: (noteId: number) => Promise<NoteShare[]>;
  revokeShare: (noteId: number, userId: number) => Promise<void>;
  exportNotes: () => Promise<VaultBackup>;
  /** A company's items, for its owner (also while the company is suspended). */
  exportCompany: (companyId: number) => Promise<VaultBackup>;
  importNotes: (
    notes: ImportedNote[]
  ) => Promise<{ imported: number; failed: { title: string; message: string }[] }>;
  fetchCollections: () => Promise<CollectionItem[]>;
  createCollection: (name: string) => Promise<CollectionItem>;
  /** companyId: the collection is that company's (its list holds the encrypted name). */
  renameCollection: (id: number, name: string, companyId?: number | null) => Promise<CollectionItem>;
  deleteCollection: (id: number) => Promise<void>;
  addNotesToCollection: (
    id: number,
    noteIds: number[]
  ) => Promise<{ added: number; skipped: number }>;
  removeNoteFromCollection: (id: number, noteId: number) => Promise<void>;
  availableCollectionNotes: (
    id: number
  ) => Promise<{ id: number; title: string }[]>;
  shareCollection: (
    id: number,
    identifiers: string[],
    permission?: "view" | "edit",
    expiresIn?: string
  ) => Promise<{ shared: any[]; failed: { identifier: string; message: string }[] }>;
  getCollectionShares: (id: number) => Promise<any[]>;
  revokeCollectionShare: (id: number, userId: number) => Promise<void>;
  emptyTrash: () => Promise<number>;
  bulkUpdateNotes: (
    noteIds: number[],
    action: "trash" | "move",
    collectionId?: number | null
  ) => Promise<{ updated: number; skipped: number }>;
  setSelectedCategory: (category: string) => void;
  setSearchQuery: (query: string) => void;
}

export interface VaultBackup {
  version: number;
  exportedAt: string;
  skipped: number;
  notes: Partial<Note>[];
}

/** A backup file from the server, with end-to-end items opened here (only this browser can). */
const openBackup = async (input: any): Promise<VaultBackup> => {
  // Encrypted collection names come empty, with ids: filled in from the names opened here.
  const backup = {
    ...input,
    notes: (input?.notes || []).map((note: any) => {
      const ids: number[] = note.collectionIds || [];
      const names = (note.collections || []).map((name: string, at: number) => name || collectionName(ids[at]));
      const named = { ...note, collections: names, collection: note.collection || names[0] || null };
      delete named.collectionIds;
      return named;
    }),
  };
  if (!backup.notes.some((note: Partial<Note>) => note.e2e)) return backup;
  // End-to-end items come sealed: open them for the backup file.
  const opened = await openNotes(backup.notes as Partial<Note>[]);
  return {
    ...backup,
    skipped: backup.skipped + opened.filter((note) => (note.content as NoteContent)?.decryptionFailed).length,
    notes: opened
      .filter((note) => !(note.content as NoteContent)?.decryptionFailed)
      .map((note) => {
        const plain: Partial<Note> = { ...note };
        delete plain.e2e;
        delete plain.e2eId;
        delete plain.itemKey;
        delete plain.encData;
        delete (plain as { e2eKeys?: unknown }).e2eKeys;
        return plain;
      }),
  };
};

/** The person's collections, names opened. */
/** The personal collections, or a company's when companyId is given. */
const myCollections = async (
  companyId?: number | null
): Promise<(CollectionItem & { encName?: string; nameKey?: string; e2eKey?: string })[]> =>
  openCollectionNames((await axios.get(companyId ? `/api/companies/${companyId}/collections` : "/api/collections")).data);

/** The server can't compare encrypted names, so a duplicate is caught here. */
const assertNewName = async (name: string, exceptId?: number, companyId?: number | null) => {
  const wanted = name.trim().toLowerCase();
  // Company collections are the company's, not anyone's own: all of them count.
  const taken = (await myCollections(companyId)).some(
    (item) => (companyId || item.isOwner) && item.id !== exceptId && item.name.trim().toLowerCase() === wanted
  );
  if (taken) throw new Error(t("youAlreadyHaveACollection", { value: name.trim() }));
};

/** Items are only ever sent sealed (stage 10.6): with the vault locked, nothing is sent. */
const requireOpenVault = () => {
  if (!e2eActive()) throw new Error(t("unlockYourVaultAndTry"));
};

/** Create an item, sealed here. */
const postNew = async ({ work, ...note }: Partial<Note>) => {
  requireOpenVault();
  // Sealed once: key copies the server asks for are made for this item key.
  const sealed = await sealCreate(note, { work: !!work });
  return (await withE2E((e2eKeys) => axios.post("/api/notes", { ...sealed, e2eKeys }))).data;
};

/**
 * Save changes to an item. End-to-end items are sealed first; moving one into
 * a shared collection makes it readable, then saves the changes as usual.
 */
const saveChanges = async (id: number, changes: Partial<Note>) => {
  requireOpenVault();
  // Sealed items are saved whole: start from the server's latest copy, not
  // the list in memory, so a change made elsewhere meanwhile isn't undone.
  const current = await openNote((await axios.get(`/api/notes/${id}`)).data);
  if (!current.e2e) throw new Error(t("thisItemIsntEndTo"));
  const body = await sealUpdate(current, changes);
  return (await withE2E((e2eKeys) => axios.put(`/api/notes/${id}`, { ...body, e2eKeys }))).data;
};

/** Import into an end-to-end vault: collections by name, each item sealed here. */
const importSealed = async (notes: ImportedNote[]) => {
  const collections: CollectionItem[] = await myCollections();
  const byName = new Map(collections.filter((item) => item.isOwner).map((item) => [item.name.toLowerCase(), item.id]));
  let imported = 0;
  const failed: { title: string; message: string }[] = [];
  for (const item of notes) {
    const title = String(item?.title || "").trim();
    try {
      if (!title) throw new Error(t("titleIsRequired"));
      const collectionIds: number[] = [];
      for (const raw of item.collections || []) {
        const name = String(raw || "").trim().slice(0, 100);
        if (!name) continue;
        let id = byName.get(name.toLowerCase());
        if (!id) {
          id = (await axios.post("/api/collections", await sealNewCollectionName(name))).data.id as number;
          byName.set(name.toLowerCase(), id);
        }
        collectionIds.push(id);
      }
      const rest: Partial<ImportedNote> = { ...item };
      delete rest.collections;
      await postNew({ ...rest, title: title.slice(0, 255), tags: (item.tags || []).slice(0, 20), collectionIds } as Partial<Note>);
      imported += 1;
    } catch {
      failed.push({ title: title || t("untitled"), message: t("couldNotImportThisNote") });
    }
  }
  return { imported, failed };
};

export const useNoteStore = create<NoteStore>((set, get) => ({
  notes: [],
  loading: false,
  error: null,
  selectedCategory: "all",
  searchQuery: "",
  projects: [],

  fetchNotes: async (filters) => {
    set({ loading: true, error: null });
    try {
      const params = new URLSearchParams();
      if (filters?.category && filters.category !== "all") {
        params.append("category", filters.category);
      }
      if (!e2eActive() && filters?.project && filters.project !== "all") {
        params.append("project", filters.project);
      }
      // End-to-end vaults filter here: the server can't read these items.
      const clientSide = e2eActive();
      if (!clientSide && filters?.tag && filters.tag !== "all") {
        params.append("tag", filters.tag);
      }
      if (!clientSide && filters?.search) {
        params.append("search", filters.search);
      }
      if (filters?.isFavorite) {
        params.append("isFavorite", "true");
      }
      if (filters?.sharedOnly) {
        params.append("sharedOnly", "true");
      }
      if (filters?.trash) {
        params.append("trash", "true");
      }
      if (filters?.collectionId) {
        params.append("collection", String(filters.collectionId));
      }
      if (filters?.companyId) {
        params.append("company", String(filters.companyId));
      }

      const response = await axios.get(`/api/notes?${params.toString()}`);
      set({ notes: await prepareNotes(response.data, filters), loading: false });
    } catch (error: any) {
      set({ error: error.message, loading: false });
    }
  },

  recheckAwaitingKeys: async () => {
    const waiting = get().notes.filter((note) => (note.content as NoteContent | null)?.awaitingKey);
    const opened = new Map<number, Note>();
    for (const note of waiting) {
      try {
        const fresh = await openNote((await axios.get(`/api/notes/${note.id}`)).data);
        if (!(fresh.content as NoteContent | null)?.awaitingKey) opened.set(note.id, fresh);
      } catch {
        // Gone or unreachable now: the next list load sorts it out.
      }
    }
    if (opened.size) {
      set((state) => ({ notes: state.notes.map((note) => opened.get(note.id) || note) }));
    }
    return opened.size;
  },

  getNote: async (id) => {
    set({ loading: true, error: null });
    try {
      const response = await axios.get(`/api/notes/${id}`);
      set({ loading: false });
      return openNote(response.data);
    } catch (error: any) {
      set({ error: error.message, loading: false });
      throw error;
    }
  },

  createNote: async (note) => {
    set({ loading: true, error: null });
    try {
      const saved = await openNote(await postNew(note));
      set((state) => ({
        notes: [saved, ...state.notes],
        loading: false,
      }));
      return saved;
    } catch (error: any) {
      set({ error: error.message, loading: false });
      throw error;
    }
  },

  updateNote: async (id, note) => {
    set({ loading: true, error: null });
    try {
      const saved = await openNote(await saveChanges(id, note));
      set((state) => ({
        notes: state.notes.map((n) => (n.id === id ? saved : n)),
        loading: false,
      }));
      return saved;
    } catch (error: any) {
      set({ error: error.message, loading: false });
      throw error;
    }
  },

  deleteNote: async (id) => {
    set({ loading: true, error: null });
    try {
      await axios.delete(`/api/notes/${id}`);
      set((state) => ({
        notes: state.notes.filter((n) => n.id !== id),
        loading: false,
      }));
    } catch (error: any) {
      set({ error: error.message, loading: false });
      throw error;
    }
  },

  restoreNote: async (id) => {
    set({ loading: true, error: null });
    try {
      await axios.post(`/api/notes/${id}/restore`);
      set((state) => ({
        notes: state.notes.filter((n) => n.id !== id),
        loading: false,
      }));
    } catch (error: any) {
      set({ error: error.message, loading: false });
      throw error;
    }
  },

  searchUsers: async (query, companyId) => {
    const response = await axios.get("/api/auth/users", {
      params: { q: query, ...(companyId ? { company: companyId } : {}) },
    });
    return response.data;
  },

  toggleFavorite: async (id) => {
    const note = get().notes.find((n) => n.id === id);
    if (!note) return;

    const nextFavorite = !note.isFavorite;
    set((state) => ({
      notes: state.notes.map((n) =>
        n.id === id ? { ...n, isFavorite: nextFavorite } : n
      ),
    }));

    try {
      const response = await axios.post(`/api/notes/${id}/favorite`);
      const saved = await openNote(response.data);
      set((state) => ({
        notes: state.notes.map((n) => (n.id === id ? { ...saved, passwordHealth: n.passwordHealth } : n)),
      }));
    } catch (error: any) {
      set((state) => ({
        notes: state.notes.map((n) =>
          n.id === id ? { ...n, isFavorite: !nextFavorite } : n
        ),
        error: error.message,
      }));
      throw error;
    }
  },

  getNoteStats: async () => {
    set({ loading: true, error: null });
    try {
      const response = await axios.get("/api/notes/stats");
      set({ loading: false });
      return response.data;
    } catch (error: any) {
      set({ error: error.message, loading: false });
      throw error;
    }
  },

  shareNote: async (noteId, identifier, permission = "view", expiresIn = "never") => {
    const identifiers = Array.isArray(identifier) ? identifier : [identifier];
    const response = await withE2E((e2eKeys) =>
      axios.post(`/api/notes/${noteId}/share`, {
        identifiers,
        permission,
        expiresIn,
        e2eKeys,
      })
    );
    return response.data;
  },

  getNoteShares: async (noteId) => {
    const response = await axios.get(`/api/notes/${noteId}/shares`);
    return response.data;
  },

  revokeShare: async (noteId, userId) => {
    await axios.delete(`/api/notes/${noteId}/share/${userId}`);
  },

  exportNotes: async () => {
    const response = await axios.get("/api/notes/export");
    return openBackup(response.data);
  },

  exportCompany: async (companyId: number) => {
    const response = await axios.get(`/api/companies/${companyId}/export`);
    return openBackup(response.data);
  },

  importNotes: async (notes) => {
    // Each item is encrypted here: a readable copy never reaches the server.
    requireOpenVault();
    return importSealed(notes);
  },

  fetchCollections: async () => {
    const response = await axios.get("/api/collections");
    return openCollectionNames(response.data);
  },

  // End-to-end accounts: the name is encrypted here, so the duplicate check is too.
  createCollection: async (name: string) => {
    requireOpenVault();
    await assertNewName(name);
    const response = await axios.post("/api/collections", await sealNewCollectionName(name.trim()));
    return (await openCollectionNames([response.data]))[0];
  },

  renameCollection: async (id: number, name: string, companyId?: number | null) => {
    // Locked: nothing is sent, so a sealed collection's new name can't leave this browser readable.
    requireOpenVault();
    const current = (await myCollections(companyId)).find((item) => item.id === id);
    if (!current?.encName) return (await axios.put(`/api/collections/${id}`, { name })).data;
    await assertNewName(name, id, companyId);
    const response = await axios.put(`/api/collections/${id}`, await sealRenamedCollection(current, name.trim()));
    return (await openCollectionNames([response.data]))[0];
  },

  deleteCollection: async (id: number) => {
    await axios.delete(`/api/collections/${id}`);
  },

  addNotesToCollection: async (id: number, noteIds: number[]) => {
    const response = await withE2E((e2eKeys) => axios.post(`/api/collections/${id}/notes`, { noteIds, e2eKeys }));
    // A collection that just got a key: its name moves to it now, not on the next sign-in.
    runKeyTasks().catch(() => undefined);
    return response.data;
  },

  removeNoteFromCollection: async (id: number, noteId: number) => {
    await axios.delete(`/api/collections/${id}/notes/${noteId}`);
  },

  availableCollectionNotes: async (id: number) => {
    const response = await axios.get(`/api/collections/${id}/available-notes`);
    return (await openNotes(response.data)).map(({ id: noteId, title }) => ({ id: noteId as number, title: title as string }));
  },

  shareCollection: async (
    id: number,
    identifiers: string[],
    permission: "view" | "edit" = "view",
    expiresIn = "never"
  ) => {
    const response = await withE2E((e2eKeys) =>
      axios.post(`/api/collections/${id}/share`, {
        identifiers,
        permission,
        expiresIn,
        e2eKeys,
      })
    );
    runKeyTasks().catch(() => undefined);
    return response.data;
  },

  getCollectionShares: async (id: number) => {
    const response = await axios.get(`/api/collections/${id}/shares`);
    return response.data;
  },

  revokeCollectionShare: async (id: number, userId: number) => {
    await axios.delete(`/api/collections/${id}/share/${userId}`);
  },

  emptyTrash: async () => {
    const response = await axios.delete("/api/notes/trash");
    return response.data.deleted;
  },

  bulkUpdateNotes: async (noteIds, action, collectionId = null) => {
    const response = await withE2E((e2eKeys) =>
      axios.post("/api/notes/bulk", {
        noteIds,
        action,
        collectionId,
        e2eKeys,
      })
    );
    return response.data;
  },

  setSelectedCategory: (category) => {
    set({ selectedCategory: category });
    get().fetchNotes({ category, search: get().searchQuery });
  },

  setSearchQuery: (query) => {
    set({ searchQuery: query });
    get().fetchNotes({ category: get().selectedCategory, search: query });
  },
}));
