import { createId } from "../doc/id";
import { done, FIRST_PROJECT, openIndexed, projectDatabase, settled } from "../doc/idb";
import { newRoomId, rememberedRoom, syncEnabled } from "../doc/room";
import { TOP, type Folder, type FolderPatch, type Project, type ProjectPatch, type Workspace } from "./types";

const INDEX = "canvas-index";
const FOLDERS = "folders";
const PROJECTS = "projects";

let opened: Promise<IDBDatabase> | null = null;

const newProjectId = () => (syncEnabled ? newRoomId() : createId());

const firstProjectId = () => (syncEnabled ? rememberedRoom() || newRoomId() : FIRST_PROJECT);

const newProject = (id: string, folder: string, name: string): Project => {
  const now = Date.now();
  return { id, folder, name, created: now, updated: now, trashed: false };
};

const database = () =>
  (opened ??= openIndexed(INDEX, 1, (index) => {
    index.createObjectStore(FOLDERS, { keyPath: "id" });
    index.createObjectStore(PROJECTS, { keyPath: "id" }).put(newProject(firstProjectId(), TOP, "Untitled"));
  }));

async function all<T>(store: string): Promise<T[]> {
  return settled<T[]>((await database()).transaction(store, "readonly").objectStore(store).getAll());
}

async function write(store: string, change: (records: IDBObjectStore) => void) {
  const transaction = (await database()).transaction(store, "readwrite");
  change(transaction.objectStore(store));
  await done(transaction);
}

const patch = (store: string, id: string, change: object) =>
  write(store, (records) => {
    const lookup = records.get(id);
    lookup.onsuccess = () => lookup.result && records.put({ ...lookup.result, ...change });
  });

export const local: Workspace = {
  async list() {
    const [folders, projects] = await Promise.all([all<Folder>(FOLDERS), all<Project>(PROJECTS)]);
    return { folders, projects };
  },

  async getProject(id) {
    return settled<Project | undefined>((await database()).transaction(PROJECTS, "readonly").objectStore(PROJECTS).get(id));
  },

  async createProject(folder, name, id = newProjectId()) {
    const project = newProject(id, folder, name);
    await write(PROJECTS, (records) => records.put(project));
    return project;
  },

  updateProject: (id, change: ProjectPatch) => patch(PROJECTS, id, change),

  async removeProject(id) {
    await write(PROJECTS, (records) => records.delete(id));
    indexedDB.deleteDatabase(projectDatabase(id));
  },

  async createFolder(parent, name) {
    const folder: Folder = { id: createId(), parent, name, position: Date.now() };
    await write(FOLDERS, (records) => records.put(folder));
    return folder;
  },

  updateFolder: (id, change: FolderPatch) => patch(FOLDERS, id, change),

  async removeFolder(id) {
    const { folders, projects } = await this.list();
    const parent = folders.find((folder) => folder.id === id)?.parent ?? TOP;
    const transaction = (await database()).transaction([FOLDERS, PROJECTS], "readwrite");
    const folderStore = transaction.objectStore(FOLDERS);
    const projectStore = transaction.objectStore(PROJECTS);
    for (const folder of folders) if (folder.parent === id) folderStore.put({ ...folder, parent });
    for (const project of projects) if (project.folder === id) projectStore.put({ ...project, folder: parent });
    folderStore.delete(id);
    await done(transaction);
  },
};
