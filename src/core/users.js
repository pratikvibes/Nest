/* Nest is a single-user app: Pratik is the only account. His password lives in the PRATIK_PASSWORD environment variable, never in code. */
export const USERS = {
  pratik: { id: 'pratik', name: 'Pratik', initial: 'P', role: 'admin' },
};
export const USER_LIST = Object.values(USERS);
export const isAdmin = (user) => user?.role === 'admin';
/* Everything belongs to Pratik. */
export const ownerOf = (item) => (item && USERS[item.owner] ? item.owner : 'pratik');
export const userByName = (name) => USER_LIST.find((u) => u.name === name) || null;
