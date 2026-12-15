import { hashPassword } from './modules/accounts/passwords.js';

export const defaultCancellationHours = 48;

/** @type {(Omit<import('./contracts.js').Account, 'passwordHash'> & { password: string })[]} */
const demoAccounts = [
  {
    id: 'guest-1',
    email: 'guest@example.test',
    role: 'guest',
    password: 'Guest-demo-2026!',
  },
  {
    id: 'guest-2',
    email: 'guest2@example.test',
    role: 'guest',
    password: 'Guest2-demo-2026!',
  },
  {
    id: 'admin-1',
    email: 'admin@example.test',
    role: 'admin',
    password: 'Admin-demo-2026!',
  },
];

/** @type {import('./contracts.js').Room[]} */
export const demoRooms = [
  { id: 'room-101', number: '101' },
  { id: 'room-102', number: '102' },
  { id: 'room-201', number: '201' },
];

/** @param {string[]} [passwords] */
export function hashedDemoAccounts(passwords) {
  return demoAccounts.map(({ password, ...account }, index) => ({
    ...account,
    passwordHash: hashPassword(passwords?.[index] ?? password),
  }));
}
