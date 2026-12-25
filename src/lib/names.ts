const FIRST = ['Swift', 'Sly', 'Bold', 'Lucky', 'Quiet', 'Rapid', 'Brave', 'Nimble', 'Cosmic', 'Sunny'];
const SECOND = ['Fox', 'Otter', 'Lynx', 'Heron', 'Gecko', 'Badger', 'Falcon', 'Panda', 'Mole', 'Hare'];

const any = (list: string[]): string => list[Math.floor(Math.random() * list.length)];

export const randomName = (): string => `${any(FIRST)} ${any(SECOND)}`;
