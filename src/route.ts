export const projectId = /^\/p\/([a-z0-9_-]+)\/?$/.exec(location.pathname)?.[1] ?? "";

export const projectPath = (id: string) => `/p/${id}`;
