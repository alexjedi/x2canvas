export type Role = "owner" | "edit" | "view";

export const TOP = "";

export interface Folder {
  id: string;
  parent: string;
  name: string;
  position: number;
}

export interface Project {
  id: string;
  folder: string;
  name: string;
  created: number;
  updated: number;
  trashed: boolean;
  role?: Role;
}

export type FolderPatch = Partial<Omit<Folder, "id">>;
export type ProjectPatch = Partial<Omit<Project, "id" | "created" | "role">>;

export interface Workspace {
  list(): Promise<{ folders: Folder[]; projects: Project[] }>;
  getProject(id: string): Promise<Project | undefined>;
  createProject(folder: string, name: string, id?: string): Promise<Project>;
  updateProject(id: string, patch: ProjectPatch): Promise<void>;
  removeProject(id: string): Promise<void>;
  createFolder(parent: string, name: string): Promise<Folder>;
  updateFolder(id: string, patch: FolderPatch): Promise<void>;
  removeFolder(id: string): Promise<void>;
}
